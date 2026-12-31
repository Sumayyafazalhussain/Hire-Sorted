// The limits for CV files. They come from strangers, so nothing about them
// is allowed to be endless. Used in the browser and on the server.

/** The biggest file that's kept. The storage has the same limit. */
export const MAX_BYTES = 10 * 1024 * 1024;

/** The most files in one upload. */
export const MAX_FILES = 50;

/** The most emails in one import. The Inbox shows as many. */
export const MAX_EMAILS = 1000;

/** The most files kept from one email, and their size together. */
export const MAX_FILES_IN_EMAIL = 10;
export const MAX_BYTES_IN_EMAIL = 30 * 1024 * 1024;

/** What the reader may use for one file. Over any of these it's "Could not read". */
export const READING = {
  /** A CV is a few pages. With certificates added it can be longer. */
  pages: 40,
  /** How big the inside of a file may get when it's unpacked. */
  unpackedBytes: 40 * 1024 * 1024,
  /** Letters of text. A full page has about 3,000. */
  letters: 200_000,
  /** The width times the height of a picture. A phone photo has about 12 million. */
  pixels: 120_000_000,
  milliseconds: 15_000,
  /** Memory the reader may take on top of what the app already used. */
  memoryBytes: 512 * 1024 * 1024,
};
