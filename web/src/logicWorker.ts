import { Pekopuzzle } from "./_lean/Pekopuzzle/Api.ts";
import {
  SIZE,
  explainPlayerMove,
  type LastPlayerMove,
  type MoveExplanation,
} from "./generator.ts";

export type LogicWorkerRequest =
  | {
      id: number;
      kind: "classify";
      flatRegions: number[];
      prevFlat: number[];
      r: number;
      c: number;
      mark: 1 | 2;
    }
  | {
      id: number;
      kind: "explain";
      regionGrid: number[][];
      flatRegions: number[];
      solutionCols: number[];
      move: LastPlayerMove;
    };

export type LogicWorkerResponse =
  | { id: number; kind: "classify"; level: number }
  | { id: number; kind: "explain"; explanation: MoveExplanation };

self.addEventListener("message", (e: MessageEvent<LogicWorkerRequest>) => {
  const req = e.data;
  if (req.kind === "classify") {
    const lv = Number(
      Pekopuzzle.classifyMoveFlat(SIZE, req.flatRegions, req.prevFlat, req.r, req.c, req.mark),
    );
    const res: LogicWorkerResponse = { id: req.id, kind: "classify", level: lv };
    self.postMessage(res);
    return;
  }

  const explanation = explainPlayerMove(
    req.regionGrid,
    req.flatRegions,
    req.solutionCols,
    req.move,
  );
  const res: LogicWorkerResponse = { id: req.id, kind: "explain", explanation };
  self.postMessage(res);
});
