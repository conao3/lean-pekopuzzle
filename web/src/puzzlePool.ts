import { loadSharedPuzzle, type Difficulty, type VerifiedPuzzle } from "./generator.ts";
import type { PuzzleWorkerResponse } from "./puzzleWorker.ts";

interface ActiveJob {
  id: number;
  difficulty: Difficulty;
}

interface WaiterEntry {
  deliver: (puzzle: VerifiedPuzzle) => void;
  fail: (err: unknown) => void;
}

const ALL_DIFFS: readonly Difficulty[] = ["normal", "peko", "easy", "hard", "pekora"];
const MAX_ERROR_RESPAWNS = 2;

export const RESERVE: Record<Difficulty, string[]> = {
  peko: [
    "AKMEnOCj1RC85VwjbOdDvWT1z9U142dFAT-98lki8n2N",
    "AQ_rma6BwR4KPbsWEPqzqBogp2OSMJR3N982q84bxDhH",
    "AGzAHelyl9gw0tltQ7hTXThi6w12YQqjsI-N8DBJCW7t",
  ],
  easy: [
    "AbKj4acguVRsvcnNLaCoileU6d8o3aBSkXEvRq4IG_i1",
    "AbKmKXUUuDK66j5pM36KdkUHQmjE_k-9A0RBs-Hmh3AT",
    "ANlbe70VbL2uIk-X3AexCXOF8sM5OXedhM9MXAC4ltt9",
  ],
  normal: [
    "AQ-yQKQxuZhOaB9wW5C6sUcNAGeVTRBWPSNpttcxCcOi",
    "AKMKlJHSvKIPN-PwS36uZW0j_IWAhP3sc_RlE2c-JsHJ",
    "AGytvd6Yk-0hWMmpxxQdNYFfGxfLcyuLxA3pTKZ-2sib",
  ],
  hard: [
    "AbJW2YAz6HunGpwBDdpjbZjF4YJnmWU8B-wRobtHg_Kx",
    "AKMEvkd_fJAkggTYKySgoprlHOFc3dlZxeQhGnKW_M3p",
    "AbILOkPScttJDxtwn1wPh15VUv0IHTkqvmMdpr8osD5H",
  ],
  pekora: [
    "AQ_Fb0364shOpYOiEG6EniCIj-dCn4ot2uQpwlinc5pr",
    "ANn-vd2ujtw6hynR02C0OIg5TAE4uYXY1CQ0mp_4k1K6",
    "ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0",
  ],
};

// Milliseconds a request waits for the worker before falling back to a reserve puzzle.
export const MAX_WAIT_MS: Record<Difficulty, number> = {
  peko: 2500,
  easy: 2500,
  normal: 2500,
  hard: 2500,
  pekora: 4000,
};

// Number of prefetched puzzles kept per difficulty once every difficulty has one.
export const PREFETCH_DEPTH: Record<Difficulty, number> = {
  peko: 1,
  easy: 1,
  normal: 1,
  hard: 1,
  pekora: 2,
};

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
  private waiters: Record<Difficulty, WaiterEntry[]> = {
    peko: [],
    easy: [],
    normal: [],
    hard: [],
    pekora: [],
  };
  private active: ActiveJob | null = null;
  private reserveIndex = new Map<Difficulty, number>();
  private nextId = 1;
  private currentPriority: Difficulty = "normal";
  private errorRespawns = 0;

  constructor() {
    this.createWorker();
  }

  private createWorker(): void {
    if (typeof Worker === "undefined") {
      this.worker = null;
      return;
    }
    try {
      const worker = new Worker(new URL("./puzzleWorker.ts", import.meta.url), { type: "module" });
      this.worker = worker;
      const onFailure = () => {
        if (worker !== this.worker) return;
        this.handleWorkerFailure(worker);
      };
      worker.addEventListener("message", (e: MessageEvent<PuzzleWorkerResponse>) => {
        if (worker === this.worker) this.onWorkerResult(e.data);
      });
      worker.addEventListener("error", onFailure);
      worker.addEventListener("messageerror", onFailure);
    } catch {
      this.worker = null;
    }
  }

  private restartWorker(): void {
    if (this.worker) {
      this.worker.terminate?.();
      this.worker = null;
    }
    this.active = null;
    this.createWorker();
  }

  private handleWorkerFailure(worker: Worker): void {
    worker.terminate?.();
    this.worker = null;
    this.active = null;
    this.flushWaitersSync();
    if (this.errorRespawns < MAX_ERROR_RESPAWNS) {
      this.errorRespawns++;
      this.createWorker();
      this.scheduleNext();
    }
  }

  private reserve(diff: Difficulty): VerifiedPuzzle {
    const codes = RESERVE[diff];
    const index = this.reserveIndex.get(diff) ?? Math.floor(Math.random() * codes.length);
    this.reserveIndex.set(diff, (index + 1) % codes.length);
    const puzzle = loadSharedPuzzle(codes[index]);
    if (!puzzle || puzzle.difficulty !== diff) throw new Error("Invalid reserve puzzle");
    return puzzle;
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

    if (this.worker && this.active && this.active.difficulty !== diff) {
      this.restartWorker();
    }
    if (!this.worker) return this.reserve(diff);

    return new Promise<VerifiedPuzzle>((resolve, reject) => {
      const entry: WaiterEntry = {
        deliver: (puzzle: VerifiedPuzzle) => {
          clearTimeout(timer);
          resolve(puzzle);
        },
        fail: (err: unknown) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      const timer = setTimeout(() => {
        const index = this.waiters[diff].indexOf(entry);
        if (index < 0) return;
        this.waiters[diff].splice(index, 1);
        if (this.waiters[diff].length === 0 && this.active?.difficulty === diff && this.worker) {
          this.restartWorker();
          this.scheduleNext();
        }
        try {
          resolve(this.reserve(diff));
        } catch (err) {
          reject(err);
        }
      }, MAX_WAIT_MS[diff]);
      this.waiters[diff].push(entry);
      this.scheduleNext();
    });
  }

  warmAll(priority: Difficulty = "normal"): void {
    this.currentPriority = priority;
    this.scheduleNext();
  }

  private onWorkerResult(res: PuzzleWorkerResponse): void {
    if (!res || !this.active || this.active.id !== res.id) return;
    if ("error" in res) {
      if (this.worker) this.handleWorkerFailure(this.worker);
      return;
    }
    if (res.difficulty !== this.active.difficulty) return;
    this.active = null;
    this.errorRespawns = 0;
    const waiter = this.waiters[res.difficulty].shift();
    if (waiter) {
      waiter.deliver(res.puzzle);
    } else {
      this.cache[res.difficulty].push(res.puzzle);
    }
    this.scheduleNext();
  }

  private flushWaitersSync(): void {
    for (const diff of ALL_DIFFS) {
      while (this.waiters[diff].length > 0) {
        const waiter = this.waiters[diff].shift()!;
        try {
          waiter.deliver(this.reserve(diff));
        } catch (err) {
          waiter.fail(err);
        }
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
    // 3. Fill deeper prefetch buffers for slow difficulties, the active difficulty first
    if (this.cache[this.currentPriority].length < PREFETCH_DEPTH[this.currentPriority]) {
      return this.currentPriority;
    }
    for (const d of ALL_DIFFS) {
      if (this.cache[d].length < PREFETCH_DEPTH[d]) return d;
    }
    return null;
  }

  private scheduleNext(): void {
    if (!this.worker || this.active) return;
    const nextDiff = this.pickNextDifficulty();
    if (!nextDiff) return;
    const id = this.nextId++;
    this.active = { id, difficulty: nextDiff };
    try {
      this.worker.postMessage({ id, difficulty: nextDiff });
    } catch {
      this.handleWorkerFailure(this.worker);
    }
  }
}
