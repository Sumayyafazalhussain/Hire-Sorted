import type { getDocumentProxy } from "unpdf";

// Finds words in a PDF that nobody can see: white on white, too small to
// read, see-through, under a box or beside the page. Some people add them to
// influence an AI. They're left out before a CV is sent, and HR gets a note.
//
// It follows the drawing commands of one page, the way a screen would, and
// remembers for each piece of text where it is and what's behind it.

export type Page = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;
type Matrix = [number, number, number, number, number, number];
type Box = [number, number, number, number];
type Colour = [number, number, number] | null;

/** One piece of text. It runs from `from` to `to`, along its baseline. */
type Run = { from: [number, number]; to: [number, number]; size: number; text: string; hidden: boolean; unpainted: boolean };
/** Something painted. A colour that isn't known, such as a photo, is null. */
type Painted = { box: Box; colour: Colour; solid: boolean; image: boolean; after: number };

type State = {
  ctm: Matrix;
  fill: Colour;
  line: Colour;
  fillAlpha: number;
  lineAlpha: number;
  blend: string;
  mode: number;
  size: number;
  flip: number;
  glyph: number;
  letterGap: number;
  wordGap: number;
  wide: number;
  leading: number;
  rise: number;
  clip: Box | null;
};

// pdf.js numbers its drawing commands.
const OP = {
  setGState: 9, save: 10, restore: 11, transform: 12, closeStroke: 21, stroke: 20, fill: 22, eoFill: 23, closeEOFillStroke: 27, clip: 29, eoClip: 30,
  beginText: 31, setCharSpacing: 33, setWordSpacing: 34, setHScale: 35, setLeading: 36, setFont: 37, setTextRenderingMode: 38, setTextRise: 39,
  moveText: 40, setLeadingMoveText: 41, setTextMatrix: 42, nextLine: 43, showText: 44, setStrokeColorN: 53, setFillColorN: 55,
  setStrokeRGBColor: 58, setFillRGBColor: 59, shadingFill: 62, paintFormXObjectBegin: 74, paintFormXObjectEnd: 75, beginGroup: 76, endGroup: 77,
  paintImageMaskXObject: 83, paintImageXObject: 85, paintInlineImageXObject: 86, paintSolidColorImageMask: 90, constructPath: 91,
  setStrokeTransparent: 92, setFillTransparent: 93,
} as const;

/** More than this on one page isn't a CV. */
const MOST_COMMANDS = 400_000;
const MOST_PAINTED = 5_000;
/** Smaller than this can't be read on an A4 page. */
const TOO_SMALL = 3;

const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const at = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function boxOf(m: Matrix, [x0, y0, x1, y1]: ArrayLike<number> & Iterable<number>): Box {
  const corners = [at(m, x0, y0), at(m, x1, y0), at(m, x0, y1), at(m, x1, y1)];
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const both = (a: Box, b: Box | null): Box => (b ? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])] : a);
const area = ([x0, y0, x1, y1]: Box) => Math.max(0, x1 - x0) * Math.max(0, y1 - y0);

function colourOf(value: unknown): Colour {
  const hex = typeof value === "string" ? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value) : null;
  return hex ? [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16)] : null;
}

function brightness(colour: [number, number, number]): number {
  const [r, g, b] = colour.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** So close that the words can't be told from what's behind them. */
export function sameToTheEye(a: [number, number, number], b: [number, number, number]): boolean {
  if (Math.max(...a.map((c, i) => Math.abs(c - b[i]))) > 40) return false;
  const [x, y] = [brightness(a), brightness(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) < 1.2;
}

/** The box around a piece of text. */
function around({ from, to, size }: Run): Box {
  return [Math.min(from[0], to[0]), Math.min(from[1], to[1]) - size * 0.1, Math.max(from[0], to[0]), Math.max(from[1], to[1]) + size * 0.7];
}

/** True for a plain rectangle, which really covers what's under it. */
function isRectangle(path: unknown, limits: ArrayLike<number>): boolean {
  if (!ArrayBuffer.isView(path) && !Array.isArray(path)) return false;
  const data = path as unknown as ArrayLike<number>;
  let corners = 0;
  for (let i = 0; i < data.length; ) {
    // 0 is "move to", 1 "line to" and 4 "close". Anything else is a curve.
    if (data[i] === 4) {
      i++;
      continue;
    }
    if (data[i] !== 0 && data[i] !== 1) return false;
    const [x, y] = [data[i + 1], data[i + 2]];
    const near = (v: number, a: number, b: number) => Math.min(Math.abs(v - a), Math.abs(v - b)) < 0.01;
    if (!near(x, limits[0], limits[2]) || !near(y, limits[1], limits[3])) return false;
    corners++;
    i += 3;
  }
  return corners === 4 || corners === 5;
}

/** The pieces of text on a page, each with whether anyone can see it. */
async function runsOf(page: Page): Promise<Run[]> {
  const list = await page.getOperatorList({ annotationMode: 0 });
  if (list.fnArray.length > MOST_COMMANDS) return [];
  const view = page.view as Box;
  const scale = Math.max(1, (view[2] - view[0]) / 595);
  const runs: Run[] = [];
  const painted: Painted[] = [];

  let s: State = {
    ctm: [1, 0, 0, 1, 0, 0], fill: [0, 0, 0], line: [0, 0, 0], fillAlpha: 1, lineAlpha: 1, blend: "source-over", mode: 0, size: 0, flip: 1, glyph: 0.001,
    letterGap: 0, wordGap: 0, wide: 1, leading: 0, rise: 0, clip: null,
  };
  const saved: State[] = [];
  let text: Matrix = [1, 0, 0, 1, 0, 0];
  let [x, y, lineX, lineY] = [0, 0, 0, 0];
  let clipNext = false;
  /** Inside a mask nothing is painted. */
  const masks: boolean[] = [];

  const paint = (box: Box, colour: Colour, solid: boolean, image = false) => {
    const seen = both(both(box, s.clip), view);
    if (area(seen) > 0 && painted.length < MOST_PAINTED && !masks.includes(true)) painted.push({ box: seen, colour, solid, image, after: runs.length });
  };
  const move = (dx: number, dy: number) => {
    x = lineX += dx;
    y = lineY += dy;
  };

  const show = (glyphs: unknown) => {
    if (!Array.isArray(glyphs)) return;
    const m = times(s.ctm, text);
    const from = at(m, x, y + s.rise);
    let wide = 0;
    let words = "";
    for (const glyph of glyphs as (number | { unicode?: string; width?: number; isSpace?: boolean } | null)[]) {
      if (typeof glyph === "number") wide -= (glyph * s.size) / 1000;
      else if (glyph) {
        wide += ((glyph.width ?? 0) * s.size * s.glyph + s.letterGap + (glyph.isSpace ? s.wordGap : 0)) * s.flip;
        words += glyph.unicode ?? "";
      }
    }
    x += wide * s.wide;
    const run: Run = { from, to: at(m, x, y + s.rise), size: s.size * Math.hypot(m[2], m[3]), text: words, hidden: false, unpainted: s.mode === 3 };
    if (!masks.includes(true)) {
      run.hidden = isHidden(run);
      runs.push(run);
    }
  };

  const isHidden = (run: Run): boolean => {
    if (run.size < TOO_SMALL * scale) return true;
    const box = around(run);
    if (box[2] < view[0] || box[0] > view[2] || box[3] < view[1] || box[1] > view[3]) return true;
    if (s.clip) {
      const c = s.clip;
      const room = run.size;
      if (box[2] < c[0] - room || box[0] > c[2] + room || box[3] < c[1] - room || box[1] > c[3] + room) return true;
    }
    // Text can also be a shape for something else to be painted in.
    if (s.mode === 3 || s.mode === 7) return false;
    const byLine = s.mode === 1 || s.mode === 5;
    const colour = byLine ? s.line : s.fill;
    if ((byLine ? s.lineAlpha : s.fillAlpha) < 0.1) return true;
    if (!colour) return false;
    let behind: Colour = [255, 255, 255];
    const own = area(box) || 1;
    for (let i = painted.length - 1; i >= 0; i--) {
      if (area(both(painted[i].box, box)) / own < 0.5) continue;
      behind = painted[i].colour;
      break;
    }
    return behind !== null && sameToTheEye(colour, behind);
  };

  for (let i = 0; i < list.fnArray.length; i++) {
    const args = (list.argsArray[i] ?? []) as unknown[];
    switch (list.fnArray[i]) {
      case OP.save:
        saved.push({ ...s });
        break;
      case OP.restore:
      case OP.paintFormXObjectEnd:
        s = saved.pop() ?? s;
        break;
      case OP.transform:
        s.ctm = times(s.ctm, args as unknown as Matrix);
        break;
      case OP.paintFormXObjectBegin:
        saved.push({ ...s });
        if (args[0]) s.ctm = times(s.ctm, args[0] as Matrix);
        break;
      case OP.beginGroup: {
        const group = args[0] as { matrix?: Matrix; smask?: unknown } | undefined;
        saved.push({ ...s });
        masks.push(Boolean(group?.smask));
        if (group?.matrix) s.ctm = times(s.ctm, group.matrix);
        break;
      }
      case OP.endGroup:
        s = saved.pop() ?? s;
        masks.pop();
        break;
      case OP.setGState:
        for (const [key, value] of (args[0] as [string, unknown][]) ?? []) {
          if (key === "ca") s.fillAlpha = Number(value);
          else if (key === "CA") s.lineAlpha = Number(value);
          else if (key === "BM") s.blend = String(value);
        }
        break;
      case OP.setFillRGBColor:
        s.fill = colourOf(args[0]);
        break;
      case OP.setStrokeRGBColor:
        s.line = colourOf(args[0]);
        break;
      case OP.setFillColorN:
      case OP.setFillTransparent:
        s.fill = null;
        break;
      case OP.setStrokeColorN:
      case OP.setStrokeTransparent:
        s.line = null;
        break;
      case OP.clip:
      case OP.eoClip:
        clipNext = true;
        break;
      case OP.constructPath: {
        const [then, path, limits] = args as [number, unknown[], ArrayLike<number> & Iterable<number> | null];
        if (limits) {
          const box = boxOf(s.ctm, limits);
          if (then >= OP.fill && then <= OP.closeEOFillStroke) {
            paint(box, s.fillAlpha < 0.5 || s.blend !== "source-over" ? null : s.fill, s.fillAlpha > 0.95 && s.blend === "source-over" && s.fill !== null && isRectangle(path?.[0], limits));
          }
          if (clipNext) s.clip = both(box, s.clip);
        } else if (clipNext) s.clip = [0, 0, 0, 0];
        clipNext = false;
        break;
      }
      case OP.shadingFill:
        paint(s.clip ?? view, null, false);
        break;
      case OP.paintImageXObject:
      case OP.paintInlineImageXObject:
        paint(boxOf(s.ctm, [0, 0, 1, 1]), null, false, true);
        break;
      case OP.paintImageMaskXObject:
        paint(boxOf(s.ctm, [0, 0, 1, 1]), null, false);
        break;
      case OP.paintSolidColorImageMask:
        paint(boxOf(s.ctm, [0, 0, 1, 1]), s.fill, false);
        break;
      case OP.beginText:
        text = [1, 0, 0, 1, 0, 0];
        x = y = lineX = lineY = 0;
        break;
      case OP.setTextMatrix: {
        const m = (Array.isArray(args[0]) || ArrayBuffer.isView(args[0]) ? args[0] : args) as ArrayLike<number>;
        text = [m[0], m[1], m[2], m[3], m[4], m[5]];
        x = y = lineX = lineY = 0;
        break;
      }
      case OP.setFont: {
        const size = Number(args[1]) || 0;
        s.size = Math.abs(size);
        s.flip = size < 0 ? -1 : 1;
        s.glyph = glyphUnit(page, args[0]);
        break;
      }
      case OP.setCharSpacing:
        s.letterGap = Number(args[0]);
        break;
      case OP.setWordSpacing:
        s.wordGap = Number(args[0]);
        break;
      case OP.setHScale:
        s.wide = Number(args[0]) / 100;
        break;
      case OP.setLeading:
        s.leading = -Number(args[0]);
        break;
      case OP.setTextRise:
        s.rise = Number(args[0]);
        break;
      case OP.setTextRenderingMode:
        s.mode = Number(args[0]);
        break;
      case OP.moveText:
        move(Number(args[0]), Number(args[1]));
        break;
      case OP.setLeadingMoveText:
        s.leading = Number(args[1]);
        move(Number(args[0]), Number(args[1]));
        break;
      case OP.nextLine:
        move(0, s.leading);
        break;
      case OP.showText:
        show(args[0]);
        break;
    }
  }

  // A box painted afterwards covers the words.
  for (const { box, after } of painted.filter((p) => p.solid)) {
    for (const run of runs.slice(0, after)) {
      const own = around(run);
      if (!run.hidden && area(both(own, box)) / (area(own) || 1) > 0.9) run.hidden = true;
    }
  }

  // A scanner can write the words it recognised behind the picture of the
  // page. Those are the page's own words. Anywhere else nobody can see them.
  const size = area(view);
  const isPicture = painted.some((p) => p.image && area(p.box) / size > 0.5);
  const seen = runs.reduce((n, run) => n + (run.hidden || run.unpainted ? 0 : run.text.trim().length), 0);
  for (const run of runs) if (run.unpainted && !(isPicture && seen < 40)) run.hidden = true;
  return runs;
}

/** How wide a letter's unit is. Nearly always a thousandth. */
function glyphUnit(page: Page, font: unknown): number {
  try {
    if (typeof font === "string" && page.commonObjs.has(font)) {
      const unit = (page.commonObjs.get(font) as { fontMatrix?: number[] }).fontMatrix?.[0];
      if (unit && Number.isFinite(unit)) return unit;
    }
  } catch {
    // The font wasn't loaded. Its usual unit is fine.
  }
  return 0.001;
}

type Item = { str?: string; transform?: number[]; width?: number };
const bare = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

/** How far two pieces of text on one line overlap, as a part of the shorter one. 0 when they're on different lines. */
function overlap(item: { from: [number, number]; along: [number, number]; size: number; length: number }, run: Run): number {
  const to = (p: [number, number]) => [p[0] - item.from[0], p[1] - item.from[1]];
  const on = ([dx, dy]: number[]) => dx * item.along[0] + dy * item.along[1];
  const off = ([dx, dy]: number[]) => Math.abs(dy * item.along[0] - dx * item.along[1]);
  const [a, b] = [to(run.from), to(run.to)];
  if (off(a) > Math.max(item.size, run.size) * 0.35) return 0;
  const [start, end] = [Math.min(on(a), on(b)), Math.max(on(a), on(b))];
  const shared = Math.min(end, item.length) - Math.max(start, 0);
  return shared <= 0 ? 0 : shared / Math.max(0.01, Math.min(end - start, item.length));
}

/**
 * Takes the words nobody can see out of the page's text. Gives back how many
 * letters that were.
 */
export async function takeOutHidden(page: Page, items: Item[]): Promise<number> {
  const runs = (await runsOf(page)).filter((run) => run.text.trim());
  const hidden = runs.filter((run) => run.hidden);
  if (hidden.length === 0) return 0;
  const seen = runs.filter((run) => !run.hidden);
  let letters = 0;
  for (const item of items) {
    const [a, b, c, d, e, f] = item.transform ?? [];
    if (!item.str?.trim() || f === undefined) continue;
    const long = Math.hypot(a, b) || 1;
    const place = { from: [e, f] as [number, number], along: [a / long, b / long] as [number, number], size: Math.hypot(c, d), length: Math.abs(item.width ?? 0) };
    const under = hidden.filter((run) => overlap(place, run) > 0.2);
    if (under.length === 0) continue;
    const over = seen.filter((run) => overlap(place, run) > 0.2);
    const own = bare(item.str);
    const shown = bare(over.map((run) => run.text).join(""));
    // Words that can be seen stand in the same place as words that can't.
    if (shown.includes(own)) continue;
    letters += own.length;
    const isAllHidden = over.length === 0 || bare(under.map((run) => run.text).join("")).includes(own);
    item.str = isAllHidden ? "" : over.map((run) => run.text).join(" ");
  }
  return letters;
}
