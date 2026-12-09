import { Pekopuzzle } from "./_lean/Pekopuzzle/Api.ts";
import {
  SIZE,
  explainPlayerMove,
  type LastPlayerMove,
  type MoveExplanation,
} from "./generator.ts";
import type { LogicWorkerRequest, LogicWorkerResponse } from "./logicWorker.ts";

interface QueuedTask {
  req: LogicWorkerRequest;
  resolve: (res: LogicWorkerResponse) => void;
}

/**
 * Dedicated off-main-thread client for Lean-verified move scoring and reverse-inference
 * explanations. Keeps UI taps and drag-marking completely non-blocking (< 1ms per frame),
 * while prioritizing interactive explanation requests ahead of queued move-scoring tasks.
 */
export class LogicWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private busy = false;
  private inFlight: QueuedTask | null = null;
  private explainQueue: QueuedTask[] = [];
  private classifyQueue: QueuedTask[] = [];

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
      this.explainQueue.push({
        req,
        resolve: (res) => {
          if (res.kind === "explain") resolve(res.explanation);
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
    const next = this.explainQueue.shift() ?? this.classifyQueue.shift();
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
    tasks.push(...this.explainQueue.splice(0), ...this.classifyQueue.splice(0));
    for (const task of tasks) {
      const req = task.req;
      if (req.kind === "classify") {
        const lv = Number(
          Pekopuzzle.classifyMoveFlat(SIZE, req.flatRegions, req.prevFlat, req.r, req.c, req.mark),
        );
        task.resolve({ id: req.id, kind: "classify", level: lv });
      } else {
        const explanation = explainPlayerMove(
          req.regionGrid,
          req.flatRegions,
          req.solutionCols,
          req.move,
        );
        task.resolve({ id: req.id, kind: "explain", explanation });
      }
    }
  }
}
