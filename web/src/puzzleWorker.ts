import { generateVerifiedPuzzle, type Difficulty, type VerifiedPuzzle } from "./generator.ts";

export interface PuzzleWorkerRequest {
  id: number;
  difficulty: Difficulty;
}

export type PuzzleWorkerResponse =
  | {
      id: number;
      difficulty: Difficulty;
      puzzle: VerifiedPuzzle;
    }
  | {
      id: number;
      difficulty: Difficulty;
      error: string;
    };

self.addEventListener("message", (e: MessageEvent<PuzzleWorkerRequest>) => {
  const id = typeof e.data?.id === "number" ? e.data.id : -1;
  const difficulty = e.data?.difficulty;
  try {
    const puzzle = generateVerifiedPuzzle(difficulty);
    const res: PuzzleWorkerResponse = { id, difficulty, puzzle };
    self.postMessage(res);
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const res: PuzzleWorkerResponse = { id, difficulty, error };
    self.postMessage(res);
  }
});
