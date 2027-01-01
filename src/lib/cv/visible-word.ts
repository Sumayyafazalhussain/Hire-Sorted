import { sameToTheEye } from "./visible-pdf";

// Finds words in a Word file that nobody can see: marked as hidden, white on
// white, or too small to read. They're left out before a CV is sent to the
// AI, and HR gets a note. When it isn't clear what's behind the words, for
// example a coloured shape, they count as visible.

type Look = { colour?: string; size?: number; gone?: boolean; behind?: string | null };
type Style = { basedOn?: string; words: Look; paragraph: Look };
export type Styles = { usual: Look; byId: Map<string, Style>; /** Coloured shapes or pictures can be behind the words. */ shapes: boolean };

const TAG = /<(\/?)([a-zA-Z0-9]+:[a-zA-Z0-9]+)((?:\s[^<>]*?)?)(\/?)>|([^<]+)/g;
const attribute = (attributes: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1];
const isOn = (attributes: string) => !/^(?:0|false|off|none)$/i.test(attribute(attributes, "w:val") ?? "1");

/** Word can say "auto", "clear" or a colour. Null is a colour that isn't known. */
function fillOf(attributes: string): string | null | undefined {
  const fill = attribute(attributes, "w:fill");
  if (fill && /^[0-9a-f]{6}$/i.test(fill)) return fill;
  return attribute(attributes, "w:themeFill") ? null : undefined;
}

/** One setting of how words look. */
function readLook(look: Look, tag: string, attributes: string) {
  if (tag === "w:color") look.colour = attribute(attributes, "w:val");
  else if (tag === "w:sz") look.size = Number(attribute(attributes, "w:val")) / 2 || undefined;
  else if (tag === "w:vanish") look.gone = isOn(attributes);
  else if (tag === "w:shd") look.behind = fillOf(attributes);
  else if (tag === "w:highlight" && isOn(attributes)) look.behind = attribute(attributes, "w:val") === "white" ? "FFFFFF" : null;
}

const merge = (...looks: (Look | undefined)[]): Look => {
  const all: Look = {};
  for (const look of looks) {
    if (look?.colour !== undefined) all.colour = look.colour;
    if (look?.size !== undefined) all.size = look.size;
    if (look?.gone !== undefined) all.gone = look.gone;
    if (look?.behind !== undefined) all.behind = look.behind;
  }
  return all;
};

/** `all` is every part of the file with words in it, to look for shapes. */
export function readStyles(xml: string, all: string[]): Styles {
  const styles: Styles = { usual: {}, byId: new Map(), shapes: all.some(hasShapes) };
  let style: Style | null = null;
  let inWords = false;
  let inParagraph = false;
  let usual = false;
  for (const [, end, tag, attributes, closed] of xml.matchAll(TAG)) {
    if (!tag) continue;
    if (tag === "w:style") {
      style = end ? null : { words: {}, paragraph: {} };
      const id = attribute(attributes, "w:styleId");
      if (style && id) styles.byId.set(id, style);
    } else if (tag === "w:rPrDefault") usual = !end;
    else if (tag === "w:rPr") inWords = !end && !closed;
    else if (tag === "w:pPr") inParagraph = !end && !closed;
    // How a table colours its first row, and so on. That isn't followed.
    else if (tag === "w:tblStylePr") style = null;
    else if (tag === "w:basedOn" && style) style.basedOn = attribute(attributes, "w:val");
    else if (inWords && (style || usual)) readLook(style ? style.words : styles.usual, tag, attributes);
    else if (inParagraph && style) readLook(style.paragraph, tag, attributes);
  }
  return styles;
}

function hasShapes(xml: string): boolean {
  if (/<wp:anchor\b[^>]*\sbehindDoc="(?:1|true)"|<w:background\b|<v:(?:rect|shape|roundrect|oval|background)\b[^>]*\sfillcolor=/.test(xml)) return true;
  if (!xml.includes("<wps:wsp")) return false;
  return [...xml.matchAll(/<wps:spPr\b[^]*?<\/wps:spPr>/g)].some(([shape]) => {
    const inside = shape.replace(/<a:ln\b[^]*?<\/a:ln>/g, "");
    return /<a:(?:gradFill|blipFill|pattFill|schemeClr)\b/.test(inside) || /<a:srgbClr\s+val="(?!FFFFFF)/i.test(inside);
  });
}

/** A style with everything it's based on. */
function styleLook(styles: Styles, id: string | undefined, part: "words" | "paragraph"): Look {
  const chain: Look[] = [];
  for (let next = id, steps = 0; next && steps < 12; steps++) {
    const style: Style | undefined = styles.byId.get(next);
    if (!style) break;
    chain.unshift(style[part]);
    next = style.basedOn;
  }
  return merge(...chain);
}

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];

type Cell = { behind: string | null | undefined };

/**
 * The words in one part of the file, without those nobody can see. `decode`
 * turns &amp; into &. `letters` is how many were left out.
 */
export function visibleWords(xml: string, styles: Styles, decode: (text: string) => string): { text: string; letters: number } {
  let text = "";
  let letters = 0;
  const once = xml.replace(/<mc:Fallback[\s>][^]*?<\/mc:Fallback>/g, "");
  const newLine = () => {
    if (!text.endsWith("\n")) text += "\n";
  };

  // Paragraphs can hold a text box with paragraphs of its own, and cells can hold tables.
  const paragraphs: { style?: string; own: Look }[] = [];
  const cells: Cell[] = [];
  const tables: boolean[] = [];
  /** Inside a text box. Null when its colour isn't known. */
  const boxes: (string | null)[] = [];
  const shapes: (string | null)[] = [];
  let run: { style?: string; own: Look } = { own: {} };
  const path: string[] = [];

  const isGone = (): boolean => {
    const paragraph = paragraphs.at(-1);
    const look = merge(styles.usual, styleLook(styles, paragraph?.style, "words"), styleLook(styles, run.style, "words"), run.own);
    if (look.gone) return true;
    if (look.size !== undefined && look.size < 3) return true;
    if (!look.colour || !/^[0-9a-f]{6}$/i.test(look.colour)) return false;
    const around = merge(styleLook(styles, paragraph?.style, "paragraph"), paragraph?.own).behind;
    let behind: string | null | undefined = look.behind !== undefined ? look.behind : around;
    if (behind === undefined) behind = cells.at(-1)?.behind;
    if (behind === undefined && boxes.length) behind = boxes.at(-1);
    if (behind === undefined) behind = styles.shapes ? null : "FFFFFF";
    return behind !== null && sameToTheEye(rgb(look.colour), rgb(behind));
  };

  for (const [, end, tag, attributes, closed, words] of once.matchAll(TAG)) {
    if (!tag) {
      if (path.at(-1) !== "w:t") continue;
      const said = decode(words);
      if (isGone()) letters += said.replace(/\s/g, "").length;
      else text += said;
      continue;
    }
    if (end) {
      if (path.at(-1) === tag) path.pop();
      if (tag === "w:p") {
        paragraphs.pop();
        newLine();
      } else if (tag === "w:tc") cells.pop();
      else if (tag === "w:tbl") tables.pop();
      else if (tag === "w:txbxContent") boxes.pop();
      else if (tag === "wps:wsp") shapes.pop();
      else if (tag === "w:r") run = { own: {} };
      continue;
    }
    const parent = path.at(-1);
    if (!closed) path.push(tag);
    switch (tag) {
      case "w:p":
        newLine();
        if (!closed) paragraphs.push({ own: {} });
        break;
      case "w:tc":
        newLine();
        // A table's own style can colour its cells.
        cells.push({ behind: tables.at(-1) ? null : undefined });
        break;
      case "w:tbl":
        if (!closed) tables.push(false);
        break;
      case "w:tblStyle":
        if (tables.length && !/^(?:TableGrid|TableNormal|PlainTable\d?|TableGridLight)$/i.test(attribute(attributes, "w:val") ?? "")) tables[tables.length - 1] = true;
        break;
      case "wps:wsp":
        if (!closed) shapes.push(null);
        break;
      case "a:srgbClr":
        if (shapes.length && path.at(-2) === "a:solidFill" && path.at(-3) === "wps:spPr" && !closed) shapes[shapes.length - 1] = attribute(attributes, "val") ?? null;
        else if (shapes.length && closed && parent === "a:solidFill" && path.at(-2) === "wps:spPr") shapes[shapes.length - 1] = attribute(attributes, "val") ?? null;
        break;
      case "w:txbxContent":
        if (!closed) boxes.push(shapes.at(-1) ?? null);
        break;
      case "w:r":
        run = { own: {} };
        break;
      case "w:rStyle":
        if (parent === "w:rPr" && path.includes("w:r")) run.style = attribute(attributes, "w:val");
        break;
      case "w:pStyle":
        if (paragraphs.length) paragraphs[paragraphs.length - 1].style = attribute(attributes, "w:val");
        break;
      case "w:tab":
        if (parent === "w:r") text += "\t";
        break;
      case "w:br":
      case "w:cr":
        newLine();
        break;
      case "w:shd":
        if (parent === "w:tcPr" && cells.length) {
          const fill = fillOf(attributes);
          if (fill !== undefined) cells[cells.length - 1].behind = fill;
        } else if (parent === "w:pPr" && paragraphs.length) readLook(paragraphs[paragraphs.length - 1].own, tag, attributes);
        else if (parent === "w:rPr") readLook(run.own, tag, attributes);
        break;
      default:
        // The settings of a run. Those of the paragraph's end mark don't count.
        if (parent === "w:rPr" && path.includes("w:r") && path.at(-3) !== "w:pPr" && path.at(-2) !== "w:pPr") readLook(run.own, tag, attributes);
    }
  }
  return { text, letters };
}
