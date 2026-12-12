import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import {
  EXCLUDED,
  PLACED,
  SIZE,
  UNKNOWN,
  explainPlayerMove,
  findHumanHint,
  loadSharedPuzzle,
} from "./src/generator.ts";
import { LogicWorkerClient } from "./src/logicClient.ts";
import type { LogicWorkerRequest, LogicWorkerResponse } from "./src/logicWorker.ts";

const code = "ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0";
const puzzle = loadSharedPuzzle(code);
assert.ok(puzzle);
const { regionGrid, flatRegions, solutionCols } = puzzle;
const emptyBoard = () => regionGrid.map(row => row.map((): number => UNKNOWN));

function setGlobal(t: TestContext, name: string, value: unknown): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else Reflect.deleteProperty(globalThis, name);
  });
}

test("the worker posts a response with the original ID and kind for each operation", async (t) => {
  const responses: LogicWorkerResponse[] = [];
  const scope = Object.assign(new EventTarget(), {
    postMessage: (res: LogicWorkerResponse) => responses.push(res),
  });
  setGlobal(t, "self", scope);
  await import("./src/logicWorker.ts");

  const prevState = emptyBoard();
  const prevFlat = prevState.flat();
  const r = 0;
  const c = solutionCols[r];
  const mark = EXCLUDED;
  const move = { r, c, mark, prevState };
  const maxLevel = 2;
  const cases: [LogicWorkerRequest, LogicWorkerResponse][] = [
    [
      { id: 1, kind: "classify", flatRegions, prevFlat, r, c, mark },
      { id: 1, kind: "classify", level: Number(Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevFlat, r, c, mark)) },
    ],
    [
      { id: 2, kind: "explain", regionGrid, flatRegions, solutionCols, move },
      { id: 2, kind: "explain", explanation: explainPlayerMove(regionGrid, flatRegions, solutionCols, move) },
    ],
    [
      { id: 3, kind: "hint", regionGrid, flatRegions, playerStateGrid: prevState, solutionCols, maxLevel },
      { id: 3, kind: "hint", hint: findHumanHint(regionGrid, flatRegions, prevState, solutionCols, maxLevel) },
    ],
    [
      { id: 4, kind: "loadShared", code },
      { id: 4, kind: "loadShared", puzzle },
    ],
  ];
  for (const [request, response] of cases) {
    scope.dispatchEvent(new MessageEvent("message", { data: request }));
    assert.deepEqual(responses.splice(0), [response]);
  }
});

test("the client runs interactive requests ahead of queued scoring and drains both queues on worker error", async (t) => {
  const posted: LogicWorkerRequest[] = [];
  const worker = new EventTarget();
  class FakeWorker {
    addEventListener = worker.addEventListener.bind(worker);
    postMessage(req: LogicWorkerRequest) {
      posted.push(req);
    }
  }
  setGlobal(t, "Worker", FakeWorker);
  const client = new LogicWorkerClient();
  const prevState = emptyBoard();
  const c = solutionCols[0];
  const excludedCol = (c + 1) % SIZE;
  prevState[0][c] = PLACED;
  const move = { r: 0, c, mark: EXCLUDED, prevState } as const;
  const expectedExplanation = explainPlayerMove(regionGrid, flatRegions, solutionCols, {
    ...move,
    prevState: prevState.map(row => row.slice()),
  });
  const expectedLevel = Number(
    Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevState.flat(), 0, excludedCol, EXCLUDED),
  );
  const state = emptyBoard();
  state[0][c] = EXCLUDED;

  const first = client.classifyMove(flatRegions, prevState, 0, excludedCol, EXCLUDED);
  const queued = client.classifyMove(flatRegions, prevState, 0, excludedCol, EXCLUDED);
  const shared = client.loadShared(code);
  const explanation = client.explainMove(regionGrid, flatRegions, solutionCols, move);
  const hint = client.findHint(regionGrid, flatRegions, state, solutionCols);
  prevState[0][c] = UNKNOWN;
  state[0][c] = UNKNOWN;

  assert.deepEqual(posted.map(req => req.kind), ["classify"]);
  worker.dispatchEvent(new MessageEvent("message", {
    data: { id: posted[0].id, kind: "classify", level: expectedLevel },
  }));
  assert.equal(await first, expectedLevel);
  assert.deepEqual(posted.map(req => req.kind), ["classify", "loadShared"]);

  // A late duplicate must not displace the in-flight shared board request.
  worker.dispatchEvent(new MessageEvent("message", {
    data: { id: posted[0].id, kind: "classify", level: expectedLevel },
  }));
  assert.equal(posted.length, 2);
  worker.dispatchEvent(new Event("error"));
  assert.deepEqual(await shared, puzzle);
  assert.deepEqual(await explanation, expectedExplanation);
  assert.equal((await hint)?.kind, "mistakeX");
  assert.equal(await queued, expectedLevel);
  assert.equal(await client.loadShared("invalid"), null);
});
