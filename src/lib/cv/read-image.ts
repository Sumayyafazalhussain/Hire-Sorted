import { READING } from "./limits";
import { Unreadable, type ReadResult } from "./read-result";

// A photo or scan has no words to read yet: that's text recognition, in step
// 6. This only checks that it's a whole picture of a sensible size.

function check(width: number, height: number): ReadResult {
  if (width < 1 || height < 1) throw new Unreadable("damaged");
  if (width * height > READING.pixels) throw new Unreadable("limits");
  return { type: "image", text: "", pages: 1 };
}

export function readPng(file: Buffer): ReadResult {
  if (file.length < 57 || file.toString("latin1", 12, 16) !== "IHDR" || !file.includes("IDAT")) throw new Unreadable("damaged");
  // Cut off halfway, it has no end.
  if (!file.subarray(-64 * 1024).includes("IEND")) throw new Unreadable("damaged");
  return check(file.readUInt32BE(16), file.readUInt32BE(20));
}

export function readJpeg(file: Buffer): ReadResult {
  // Goes from one marker to the next until the one with the size.
  for (let at = 2; at + 9 < file.length; ) {
    if (file[at] !== 0xff) throw new Unreadable("damaged");
    const marker = file[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    // The picture itself starts before its size was given.
    if (marker === 0xda || marker === 0xd9) break;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (file.indexOf(Buffer.from([0xff, 0xda]), at) < 0) break;
      return check(file.readUInt16BE(at + 7), file.readUInt16BE(at + 5));
    }
    const length = file.readUInt16BE(at + 2);
    if (length < 2) break;
    at += 2 + length;
  }
  throw new Unreadable("damaged");
}
