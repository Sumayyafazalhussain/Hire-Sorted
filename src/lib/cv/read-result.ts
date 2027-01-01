import type { FileType } from "@/lib/fake-data";

/** Why a file can't be read. "limits" is too long, too big inside or too slow. */
export type ReadProblem = "password" | "damaged" | "limits" | "unsupported";

export type ReadResult = {
  type: FileType;
  text: string;
  pages: number;
  /** How many letters nobody can see were left out. Only when that was asked for. */
  hidden?: number;
};

/** Stops reading, with the reason. */
export class Unreadable extends Error {
  readonly problem: ReadProblem;
  constructor(problem: ReadProblem) {
    super(`Can't read this file: ${problem}`);
    this.problem = problem;
    this.name = "Unreadable";
  }
}
