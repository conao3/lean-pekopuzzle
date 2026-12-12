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
    }
  | {
      id: number;
      kind: "hint";
      regionGrid: number[][];
      flatRegions: number[];
      playerStateGrid: number[][];
      solutionCols: number[];
      maxLevel: number;
    }
  | {
      id: number;
      kind: "loadShared";
      code: string;
    };

export type LogicWorkerResponse =
  | { id: number; kind: "classify"; level: number }
  | { id: number; kind: "explain"; explanation: MoveExplanation }
  | { id: number; kind: "hint"; hint: HumanHint | null }
  | { id: number; kind: "loadShared"; puzzle: VerifiedPuzzle | null };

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

  if (req.kind === "explain") {
    const explanation = explainPlayerMove(
      req.regionGrid,
      req.flatRegions,
      req.solutionCols,
      req.move,
    );
    const res: LogicWorkerResponse = { id: req.id, kind: "explain", explanation };
    self.postMessage(res);
    return;
  }

  if (req.kind === "hint") {
    const hint = findHumanHint(
      req.regionGrid,
      req.flatRegions,
      req.playerStateGrid,
      req.solutionCols,
      req.maxLevel,
    );
    const res: LogicWorkerResponse = { id: req.id, kind: "hint", hint };
    self.postMessage(res);
    return;
  }

  const puzzle = loadSharedPuzzle(req.code);
  const res: LogicWorkerResponse = { id: req.id, kind: "loadShared", puzzle };
  self.postMessage(res);
});
