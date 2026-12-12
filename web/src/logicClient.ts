import { Pekopuzzle } from "./_lean/Pekopuzzle/Api.ts";
import {
  SIZE,
  explainPlayerMove,
  findHumanHint,
  loadSharedPuzzle,
  type HumanHint,
  type LastPlayerMove,
  type MoveExplanation,
  type VerifiedPuzzle,
} from "./generator.ts";
import type { LogicWorkerRequest, LogicWorkerResponse } from "./logicWorker.ts";

interface QueuedTask {
  req: LogicWorkerRequest;
  resolve: (res: LogicWorkerResponse) => void;
}

/**
 * Dedicated off-main-thread client for Lean-verified move scoring, hints,
 * reverse-inference explanations, and shared board verification.
 * Interactive requests (hint, explain, loadShared) always run ahead of queued scoring tasks.
 */
export class LogicWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private busy = false;
  private inFlight: QueuedTask | null = null;
  private priorityQueue: QueuedTask[] = [];
  private classifyQueue: QueuedTask[] = [];
  private explanationCache: { key: string; result: Promise<MoveExplanation> } | null = null;
  private hintBoard = "";
  private hintCache = new Map<number, Promise<HumanHint | null>>();

  constructor() {
    if (typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(new URL("./logicWorker.ts", import.meta.url), {
          type: "module",
        });
        this.worker.addEventListener("message", (e: MessageEvent<LogicWorkerResponse>) => {
          this.onResponse(e.data);
        });
        this.worker.addEventListener("error", () => {
          this.worker = null;
          this.flushSync();
        });
      } catch {
        this.worker = null;
      }
    }
  }

  classifyMove(
    flatRegions: number[],
    prevState: number[][],
    r: number,
    c: number,
    mark: 1 | 2,
  ): Promise<number> {
    const prevFlat = prevState.flat();
    if (!this.worker) {
      return Promise.resolve(
        Number(Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevFlat, r, c, mark)),
      );
    }
    return new Promise<number>((resolve) => {
      const req: LogicWorkerRequest = {
        id: this.nextId++,
        kind: "classify",
        flatRegions,
        prevFlat,
        r,
        c,
        mark,
      };
      this.classifyQueue.push({
        req,
        resolve: (res) => resolve(res.kind === "classify" ? res.level : 0),
      });
      this.pump();
    });
  }

  explainMove(
    regionGrid: number[][],
    flatRegions: number[],
    solutionCols: number[],
    move: LastPlayerMove,
  ): Promise<MoveExplanation> {
    const { r, c, mark, prevState } = move;
    const key = JSON.stringify([regionGrid, flatRegions, solutionCols, r, c, mark, prevState]);
    if (this.explanationCache?.key === key) return this.explanationCache.result;

    const snapshot = { r, c, mark, prevState: prevState.map(row => row.slice()) };
    const result = this.computeExplanation(regionGrid, flatRegions, solutionCols, snapshot);
    this.explanationCache = { key, result };
    void result.catch(() => {
      if (this.explanationCache?.result === result) this.explanationCache = null;
    });
    return result;
  }

  private computeExplanation(
    regionGrid: number[][],
    flatRegions: number[],
    solutionCols: number[],
    move: LastPlayerMove,
  ): Promise<MoveExplanation> {
    if (!this.worker) {
      return Promise.resolve(explainPlayerMove(regionGrid, flatRegions, solutionCols, move));
    }
    return new Promise<MoveExplanation>((resolve) => {
      const req: LogicWorkerRequest = {
        id: this.nextId++,
        kind: "explain",
        regionGrid,
        flatRegions,
        solutionCols,
        move,
      };
      this.priorityQueue.push({
        req,
        resolve: (res) => {
          if (res.kind === "explain") resolve(res.explanation);
        },
      });
      this.pump();
    });
  }

  clearHelpCache(): void {
    this.explanationCache = null;
    this.hintBoard = "";
    this.hintCache.clear();
  }

  findHint(
    regionGrid: number[][],
    flatRegions: number[],
    playerStateGrid: number[][],
    solutionCols: number[],
    maxLevel = 5,
  ): Promise<HumanHint | null> {
    const board = JSON.stringify([regionGrid, flatRegions, solutionCols, playerStateGrid]);
    if (board !== this.hintBoard) {
      this.hintCache.clear();
      this.hintBoard = board;
    }
    const cached = this.hintCache.get(maxLevel);
    if (cached) return cached;

    const result = this.computeHint(regionGrid, flatRegions, playerStateGrid, solutionCols, maxLevel);
    this.hintCache.set(maxLevel, result);
    void result.catch(() => {
      if (this.hintCache.get(maxLevel) === result) this.hintCache.delete(maxLevel);
    });
    return result;
  }

  private computeHint(
    regionGrid: number[][],
    flatRegions: number[],
    playerStateGrid: number[][],
    solutionCols: number[],
    maxLevel: number,
  ): Promise<HumanHint | null> {
    const snapshot = playerStateGrid.map((row) => row.slice());
    if (!this.worker) {
      return Promise.resolve(
        findHumanHint(regionGrid, flatRegions, snapshot, solutionCols, maxLevel),
      );
    }
    return new Promise<HumanHint | null>((resolve) => {
      const req: LogicWorkerRequest = {
        id: this.nextId++,
        kind: "hint",
        regionGrid,
        flatRegions,
        playerStateGrid: snapshot,
        solutionCols,
        maxLevel,
      };
      this.priorityQueue.push({
        req,
        resolve: (res) => {
          if (res.kind === "hint") resolve(res.hint);
        },
      });
      this.pump();
    });
  }

  loadShared(code: string): Promise<VerifiedPuzzle | null> {
    if (!this.worker) {
      return Promise.resolve(loadSharedPuzzle(code));
    }
    return new Promise<VerifiedPuzzle | null>((resolve) => {
      const req: LogicWorkerRequest = {
        id: this.nextId++,
        kind: "loadShared",
        code,
      };
      this.priorityQueue.push({
        req,
        resolve: (res) => {
          if (res.kind === "loadShared") resolve(res.puzzle);
        },
      });
      this.pump();
    });
  }

  clearPendingClassifications(): void {
    const dropped = this.classifyQueue.splice(0, this.classifyQueue.length);
    for (const item of dropped) {
      item.resolve({ id: item.req.id, kind: "classify", level: 0 });
    }
  }

  private pump(): void {
    if (!this.worker || this.busy) return;
    const next = this.priorityQueue.shift() ?? this.classifyQueue.shift();
    if (!next) return;
    this.busy = true;
    this.inFlight = next;
    this.worker.postMessage(next.req);
  }

  private onResponse(res: LogicWorkerResponse): void {
    this.busy = false;
    const current = this.inFlight;
    this.inFlight = null;
    if (current && current.req.id === res.id) {
      current.resolve(res);
    }
    this.pump();
  }

  private flushSync(): void {
    this.busy = false;
    const tasks: QueuedTask[] = [];
    if (this.inFlight) {
      tasks.push(this.inFlight);
      this.inFlight = null;
    }
    tasks.push(...this.priorityQueue.splice(0), ...this.classifyQueue.splice(0));
    for (const task of tasks) {
      const req = task.req;
      if (req.kind === "classify") {
        const lv = Number(
          Pekopuzzle.classifyMoveFlat(SIZE, req.flatRegions, req.prevFlat, req.r, req.c, req.mark),
        );
        task.resolve({ id: req.id, kind: "classify", level: lv });
      } else if (req.kind === "explain") {
        const explanation = explainPlayerMove(
          req.regionGrid,
          req.flatRegions,
          req.solutionCols,
          req.move,
        );
        task.resolve({ id: req.id, kind: "explain", explanation });
      } else if (req.kind === "hint") {
        const hint = findHumanHint(
          req.regionGrid,
          req.flatRegions,
          req.playerStateGrid,
          req.solutionCols,
          req.maxLevel,
        );
        task.resolve({ id: req.id, kind: "hint", hint });
      } else {
        const puzzle = loadSharedPuzzle(req.code);
        task.resolve({ id: req.id, kind: "loadShared", puzzle });
      }
    }
  }
}
