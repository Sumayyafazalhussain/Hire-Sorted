import "server-only";

import { Worker } from "node:worker_threads";
import { READING } from "./limits";
import type { ReadProblem, ReadResult } from "./read-result";

// Reads one CV file, with limits on time and memory. The file comes from a
// stranger, so it's read in a thread of its own that can be stopped at any
// moment. One file is read at a time, so the memory measured is that file's.

export type FileRead = { result: ReadResult; problem?: undefined } | { problem: ReadProblem; result?: undefined };

/** The reader itself couldn't start. That says nothing about the file. */
export class ReaderDidNotStart extends Error {
  readonly code: string;
  constructor(error: unknown) {
    super("The file reader didn't start.");
    this.name = "ReaderDidNotStart";
    const { code, name } = (error ?? {}) as NodeJS.ErrnoException;
    this.code = code ?? name ?? typeof error;
  }
}

let turn: Promise<unknown> = Promise.resolve();

/**
 * With `visibleOnly`, words nobody can see on the page are left out. That's
 * for what is sent to the AI. An import keeps everything.
 */
export function readFile(bytes: Uint8Array, { visibleOnly = false } = {}): Promise<FileRead> {
  const mine = turn.then(() => readNow(bytes, visibleOnly));
  turn = mine.catch(() => {});
  return mine;
}

function readNow(bytes: Uint8Array, visibleOnly: boolean): Promise<FileRead> {
  return new Promise((resolve, reject) => {
    const before = process.memoryUsage().rss;
    const file = new Uint8Array(bytes);
    let thread: Worker;
    try {
      thread = new Worker(new URL("./reader-thread.ts", import.meta.url), {
        // Inside an object: Next.js adds a note of its own to what's sent here.
        workerData: { file, visibleOnly },
        transferList: [file.buffer],
        // It gets none of the app's settings or keys, and can't print anything.
        env: {},
        stdout: true,
        stderr: true,
        resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 32 },
      });
    } catch (error) {
      return reject(new ReaderDidNotStart(error));
    }
    const end = (answer: FileRead) => {
      clearTimeout(late);
      clearInterval(watch);
      thread.removeAllListeners();
      // An error on the way out has nobody waiting for it.
      thread.on("error", () => {});
      void thread.terminate();
      resolve(answer);
    };
    const late = setTimeout(() => end({ problem: "limits" }), READING.milliseconds);
    const watch = setInterval(() => {
      if (process.memoryUsage().rss - before > READING.memoryBytes) end({ problem: "limits" });
    }, 40);
    let started = false;
    thread.on("message", (answer: FileRead | "started") => {
      if (answer === "started") started = true;
      else end(answer);
    });
    thread.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ERR_WORKER_OUT_OF_MEMORY") return end({ problem: "limits" });
      if (started) return end({ problem: "damaged" });
      clearTimeout(late);
      clearInterval(watch);
      reject(new ReaderDidNotStart(error));
    });
    thread.once("exit", () => end({ problem: "damaged" }));
  });
}
