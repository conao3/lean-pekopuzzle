import type { HumanHint, LastPlayerMove, MoveExplanation, VerifiedPuzzle } from "./generator.ts";
import {
  dispatchLogicRequest,
  type LogicWorkerRequest,
  type LogicWorkerResponse,
} from "./logicDispatch.ts";
import type { LogicWorkerErrorResponse } from "./logicWorker.ts";

// Milliseconds a shared board may occupy the worker before it is rejected as unverifiable.
export const SHARED_VERIFY_TIMEOUT_MS = 10_000;

interface QueuedTask {
  req: LogicWorkerRequest;
  resolve: (res: LogicWorkerResponse) => void;
  reject: (err: unknown) => void;
}

/**
 * Dedicated off-main-thread client for Lean-verified move scoring, hints,
 * reverse-inference explanations, and shared board verification.
 * Interactive requests (hint, explain, loadShared) always run ahead of queued scoring tasks.
 * A shared board that exceeds SHARED_VERIFY_TIMEOUT_MS resolves to null, and the remaining
 * requests continue on a fresh worker.
 */
export class LogicWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private inFlight: QueuedTask | null = null;
  private sharedTimer: ReturnType<typeof setTimeout> | null = null;
  private priorityQueue: QueuedTask[] = [];
  private classifyQueue: QueuedTask[] = [];
  private explanationCache: { key: string; result: Promise<MoveExplanation> } | null = null;
  private hintBoard = "";
  private hintCache = new Map<number, Promise<HumanHint | null>>();

  constructor() {
    this.createWorker();
  }

  private createWorker(): void {
    if (typeof Worker === "undefined") {
      this.worker = null;
      return;
    }
    try {
      const worker = new Worker(new URL("./logicWorker.ts", import.meta.url), {
        type: "module",
      });
      this.worker = worker;
      const onFailure = () => {
        if (this.worker !== worker) return;
        worker.terminate?.();
        this.worker = null;
        this.flushSync();
      };
      worker.addEventListener(
        "message",
        (e: MessageEvent<LogicWorkerResponse | LogicWorkerErrorResponse>) => {
          if (this.worker === worker) this.onResponse(e.data);
        },
      );
      worker.addEventListener("error", onFailure);
      worker.addEventListener("messageerror", onFailure);
    } catch {
      this.worker = null;
    }
  }

  private request<T extends LogicWorkerRequest>(
    req: T,
  ): Promise<Extract<LogicWorkerResponse, { kind: T["kind"] }>>;
  private request(req: LogicWorkerRequest): Promise<LogicWorkerResponse> {
    if (!this.worker) {
      return new Promise<LogicWorkerResponse>((resolve) => {
        resolve(dispatchLogicRequest(req));
      });
    }
    return new Promise<LogicWorkerResponse>((resolve, reject) => {
      const queue = req.kind === "classify" ? this.classifyQueue : this.priorityQueue;
      queue.push({ req, resolve, reject });
      this.pump();
    });
  }

  classifyMove(
    flatRegions: number[],
    prevState: number[][],
    r: number,
    c: number,
    mark: 1 | 2,
  ): Promise<number> {
    let prevFlat: number[];
    try {
      prevFlat = prevState.flat();
    } catch (err) {
      return Promise.reject(err);
    }
    return this.request({
      id: this.nextId++,
      kind: "classify",
      flatRegions,
      prevFlat,
      r,
      c,
      mark,
    }).then((res) => res.level);
  }

  explainMove(
    regionGrid: number[][],
    flatRegions: number[],
    solutionCols: number[],
    move: LastPlayerMove,
  ): Promise<MoveExplanation> {
    let key: string;
    let copiedMove: LastPlayerMove;
    try {
      const { r, c, mark, prevState } = move;
      key = JSON.stringify([regionGrid, flatRegions, solutionCols, r, c, mark, prevState]);
      if (this.explanationCache?.key === key) return this.explanationCache.result;
      copiedMove = { r, c, mark, prevState: prevState.map((row) => row.slice()) };
    } catch (err) {
      return Promise.reject(err);
    }

    const result = this.request({
      id: this.nextId++,
      kind: "explain",
      regionGrid,
      flatRegions,
      solutionCols,
      move: copiedMove,
    }).then((res) => res.explanation);
    this.explanationCache = { key, result };
    void result.catch(() => {
      if (this.explanationCache?.result === result) this.explanationCache = null;
    });
    return result;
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
    let board: string;
    let copiedGrid: number[][];
    try {
      board = JSON.stringify([regionGrid, flatRegions, solutionCols, playerStateGrid]);
      copiedGrid = playerStateGrid.map((row) => row.slice());
    } catch (err) {
      return Promise.reject(err);
    }
    if (board !== this.hintBoard) {
      this.hintCache.clear();
      this.hintBoard = board;
    }
    const cached = this.hintCache.get(maxLevel);
    if (cached) return cached;

    const result = this.request({
      id: this.nextId++,
      kind: "hint",
      regionGrid,
      flatRegions,
      playerStateGrid: copiedGrid,
      solutionCols,
      maxLevel,
    }).then((res) => res.hint);
    this.hintCache.set(maxLevel, result);
    void result.catch(() => {
      if (this.hintCache.get(maxLevel) === result) this.hintCache.delete(maxLevel);
    });
    return result;
  }

  loadShared(code: string): Promise<VerifiedPuzzle | null> {
    return this.request({ id: this.nextId++, kind: "loadShared", code }).then((res) => res.puzzle);
  }

  clearPendingClassifications(): void {
    const dropped = this.classifyQueue.splice(0, this.classifyQueue.length);
    for (const item of dropped) {
      item.resolve({ id: item.req.id, kind: "classify", level: 0 });
    }
  }

  private pump(): void {
    if (!this.worker || this.inFlight) return;
    const next = this.priorityQueue.shift() ?? this.classifyQueue.shift();
    if (!next) return;
    this.inFlight = next;
    try {
      this.worker.postMessage(next.req);
      if (next.req.kind === "loadShared") {
        this.sharedTimer = setTimeout(() => this.onSharedTimeout(next), SHARED_VERIFY_TIMEOUT_MS);
      }
    } catch (err) {
      this.inFlight = null;
      next.reject(err);
      this.pump();
    }
  }

  private clearSharedTimer(): void {
    if (this.sharedTimer !== null) clearTimeout(this.sharedTimer);
    this.sharedTimer = null;
  }

  private onSharedTimeout(task: QueuedTask): void {
    this.sharedTimer = null;
    if (this.inFlight !== task) return;
    this.inFlight = null;
    task.resolve({ id: task.req.id, kind: "loadShared", puzzle: null });
    this.worker?.terminate();
    this.createWorker();
    if (this.worker) this.pump();
    else this.flushSync();
  }

  private onResponse(res: LogicWorkerResponse | LogicWorkerErrorResponse): void {
    const current = this.inFlight;
    if (!current || !res || current.req.id !== res.id) return;
    this.clearSharedTimer();
    this.inFlight = null;
    if (res.kind === "error") {
      current.reject(new Error(res.error));
    } else if (res.kind === current.req.kind) {
      current.resolve(res);
    } else {
      try {
        current.resolve(dispatchLogicRequest(current.req));
      } catch (err) {
        current.reject(err);
      }
    }
    this.pump();
  }

  private flushSync(): void {
    this.clearSharedTimer();
    const tasks: QueuedTask[] = [];
    if (this.inFlight) {
      tasks.push(this.inFlight);
      this.inFlight = null;
    }
    tasks.push(...this.priorityQueue.splice(0), ...this.classifyQueue.splice(0));
    for (const task of tasks) {
      try {
        task.resolve(dispatchLogicRequest(task.req));
      } catch (err) {
        task.reject(err);
      }
    }
  }
}
