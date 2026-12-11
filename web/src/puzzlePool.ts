import { generateVerifiedPuzzle, type Difficulty, type VerifiedPuzzle } from "./generator.ts";

interface WorkerResponse {
  id: number;
  difficulty: Difficulty;
  puzzle: VerifiedPuzzle;
}

const ALL_DIFFS: readonly Difficulty[] = ["normal", "peko", "easy", "hard", "pekora"];

/**
 * Background puzzle pool backed by a dedicated Web Worker.
 * Keeps exact-level verified puzzles pre-generated off the main thread so
 * switching difficulties or pressing "New Puzzle" feels instantaneous.
 */
export class PuzzlePool {
  private worker: Worker | null = null;
  private cache: Record<Difficulty, VerifiedPuzzle[]> = {
    peko: [],
    easy: [],
    normal: [],
    hard: [],
    pekora: [],
  };
  private waiters: Record<Difficulty, ((p: VerifiedPuzzle) => void)[]> = {
    peko: [],
    easy: [],
    normal: [],
    hard: [],
    pekora: [],
  };
  private busy = false;
  private nextId = 1;
  private currentPriority: Difficulty = "normal";

  constructor() {
    if (typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(new URL("./puzzleWorker.ts", import.meta.url), {
          type: "module",
        });
        this.worker.addEventListener("message", (e: MessageEvent<WorkerResponse>) => {
          this.onWorkerResult(e.data);
        });
        this.worker.addEventListener("error", () => {
          this.worker = null;
          this.flushWaitersSync();
        });
      } catch {
        this.worker = null;
      }
    }
  }

  hasCached(diff: Difficulty): boolean {
    return this.cache[diff].length > 0;
  }

  async take(diff: Difficulty): Promise<VerifiedPuzzle> {
    this.currentPriority = diff;
    const cached = this.cache[diff].shift();
    if (cached) {
      this.scheduleNext();
      return cached;
    }

    if (!this.worker) {
      return generateVerifiedPuzzle(diff);
    }

    return new Promise<VerifiedPuzzle>((resolve) => {
      this.waiters[diff].push(resolve);
      this.scheduleNext();
    });
  }

  warmAll(priority: Difficulty = "normal"): void {
    this.currentPriority = priority;
    this.scheduleNext();
  }

  private onWorkerResult(res: WorkerResponse): void {
    this.busy = false;
    const waiter = this.waiters[res.difficulty].shift();
    if (waiter) {
      waiter(res.puzzle);
    } else {
      this.cache[res.difficulty].push(res.puzzle);
    }
    this.scheduleNext();
  }

  private flushWaitersSync(): void {
    for (const diff of ALL_DIFFS) {
      while (this.waiters[diff].length > 0) {
        const w = this.waiters[diff].shift()!;
        w(generateVerifiedPuzzle(diff));
      }
    }
  }

  private pickNextDifficulty(): Difficulty | null {
    // 1. Any difficulty with an active UI waiter takes top priority
    if (this.waiters[this.currentPriority].length > 0) return this.currentPriority;
    for (const d of ALL_DIFFS) {
      if (this.waiters[d].length > 0) return d;
    }
    // 2. Ensure at least 1 prefetched puzzle for the active difficulty, then the others
    if (this.cache[this.currentPriority].length < 1) return this.currentPriority;
    for (const d of ALL_DIFFS) {
      if (this.cache[d].length < 1) return d;
    }
    return null;
  }

  private scheduleNext(): void {
    if (!this.worker || this.busy) return;
    const nextDiff = this.pickNextDifficulty();
    if (!nextDiff) return;
    this.busy = true;
    this.worker.postMessage({ id: this.nextId++, difficulty: nextDiff });
  }
}
