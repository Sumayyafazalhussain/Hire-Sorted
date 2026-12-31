import { parentPort, workerData } from "node:worker_threads";
import { HEAD_BYTES, kindOf } from "./file-kind";
import { readJpeg, readPng } from "./read-image";
import { readPdf } from "./read-pdf";
import { Unreadable, type ReadResult } from "./read-result";
import { readDoc, readDocx } from "./read-word";

// Reads one file in a thread of its own, then ends. read-file.ts starts it,
// and stops it when it takes too long or too much memory, so a file made to
// block the app can't hold up anything else.

async function read(file: Buffer): Promise<ReadResult> {
  switch (kindOf(file.subarray(0, HEAD_BYTES))) {
    case "pdf":
      return await readPdf(file);
    case "zip":
      return readDocx(file);
    case "ole":
      return await readDoc(file);
    case "jpeg":
      return readJpeg(file);
    case "png":
      return readPng(file);
    default:
      throw new Unreadable("unsupported");
  }
}

parentPort?.postMessage("started");
const { file } = workerData as { file: Uint8Array };
read(Buffer.from(file.buffer, file.byteOffset, file.byteLength)).then(
  (result) => parentPort?.postMessage({ result }),
  // Only the short reason. The error itself may repeat words from the CV.
  (error: unknown) => parentPort?.postMessage({ problem: error instanceof Unreadable ? error.problem : "damaged" }),
);
