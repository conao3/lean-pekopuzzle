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
import { LogicWorkerClient, SHARED_VERIFY_TIMEOUT_MS } from "./src/logicClient.ts";
import type {
  LogicWorkerErrorResponse,
  LogicWorkerRequest,
  LogicWorkerResponse,
} from "./src/logicWorker.ts";

const code = "ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0";
const puzzle = loadSharedPuzzle(code);
assert.ok(puzzle);
const { regionGrid, flatRegions, solutionCols } = puzzle;
const emptyBoard = () => regionGrid.map((row) => row.map((): number => UNKNOWN));

function setGlobal(t: TestContext, name: string, value: unknown): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else Reflect.deleteProperty(globalThis, name);
  });
}

test("the worker posts a response with the original ID and kind for each operation", async (t) => {
  const responses: (LogicWorkerResponse | LogicWorkerErrorResponse)[] = [];
  const scope = Object.assign(new EventTarget(), {
    postMessage: (res: LogicWorkerResponse | LogicWorkerErrorResponse) => responses.push(res),
  });
  setGlobal(t, "self", scope);
  await import("./src/logicWorker.ts");

  const prevState = emptyBoard();
  const prevFlat = prevState.flat();
  const r = 0;
  const c = solutionCols[r];
  const mark = EXCLUDED;
  const move = { r, c, mark, prevState } as const;
  const maxLevel = 2;
  const cases: [LogicWorkerRequest, LogicWorkerResponse][] = [
    [
      { id: 1, kind: "classify", flatRegions, prevFlat, r, c, mark },
      {
        id: 1,
        kind: "classify",
        level: Number(Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevFlat, r, c, mark)),
      },
    ],
    [
      { id: 2, kind: "explain", regionGrid, flatRegions, solutionCols, move },
      {
        id: 2,
        kind: "explain",
        explanation: explainPlayerMove(regionGrid, flatRegions, solutionCols, move),
      },
    ],
    [
      {
        id: 3,
        kind: "hint",
        regionGrid,
        flatRegions,
        playerStateGrid: prevState,
        solutionCols,
        maxLevel,
      },
      {
        id: 3,
        kind: "hint",
        hint: findHumanHint(regionGrid, flatRegions, prevState, solutionCols, maxLevel),
      },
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

  // Malformed payload inside the worker returns an error response instead of crashing silently.
  scope.dispatchEvent(
    new MessageEvent("message", {
      data: { id: 99, kind: "loadShared", code: null as unknown as string },
    }),
  );
  const errResponses = responses.splice(0);
  assert.equal(errResponses.length, 1);
  assert.equal(errResponses[0]?.id, 99);
  assert.equal(errResponses[0]?.kind, "error");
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
    prevState: prevState.map((row) => row.slice()),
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

  assert.deepEqual(
    posted.map((req) => req.kind),
    ["classify"],
  );
  worker.dispatchEvent(
    new MessageEvent("message", {
      data: { id: posted[0].id, kind: "classify", level: expectedLevel },
    }),
  );
  assert.equal(await first, expectedLevel);
  assert.deepEqual(
    posted.map((req) => req.kind),
    ["classify", "loadShared"],
  );

  // A late duplicate must not displace the in-flight shared board request.
  worker.dispatchEvent(
    new MessageEvent("message", {
      data: { id: posted[0].id, kind: "classify", level: expectedLevel },
    }),
  );
  assert.equal(posted.length, 2);
  worker.dispatchEvent(new Event("error"));
  assert.deepEqual(await shared, puzzle);
  assert.deepEqual(await explanation, expectedExplanation);
  assert.equal((await hint)?.kind, "mistakeX");
  assert.equal(await queued, expectedLevel);
  assert.equal(await client.loadShared("invalid"), null);
});

test("messageerror terminates the worker and drains remaining tasks even when one task fails", async (t) => {
  const posted: LogicWorkerRequest[] = [];
  let terminated = false;
  const worker = new EventTarget();
  class FakeWorker {
    addEventListener = worker.addEventListener.bind(worker);
    postMessage(req: LogicWorkerRequest) {
      posted.push(req);
    }
    terminate() {
      terminated = true;
    }
  }
  setGlobal(t, "Worker", FakeWorker);
  const client = new LogicWorkerClient();

  const failingShared = client.loadShared(null as unknown as string);
  const validShared = client.loadShared(code);
  const prevState = emptyBoard();
  const c = solutionCols[0];
  const excludedCol = (c + 1) % SIZE;
  prevState[0][c] = PLACED;
  const expectedLevel = Number(
    Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevState.flat(), 0, excludedCol, EXCLUDED),
  );
  const scorePromise = client.classifyMove(flatRegions, prevState, 0, excludedCol, EXCLUDED);

  assert.equal(posted.length, 1);
  worker.dispatchEvent(new MessageEvent("messageerror"));
  assert.equal(terminated, true);

  await assert.rejects(failingShared, TypeError);
  assert.deepEqual(await validShared, puzzle);
  assert.equal(await scorePromise, expectedLevel);
});

test("synchronous exceptions without a Worker return rejected Promises instead of throwing", async (t) => {
  setGlobal(t, "Worker", undefined);
  const client = new LogicWorkerClient();

  let syncThrew = false;
  let rejectedPromise: Promise<unknown> | null = null;
  try {
    rejectedPromise = client.loadShared(null as unknown as string);
  } catch {
    syncThrew = true;
  }
  assert.equal(syncThrew, false);
  assert.ok(rejectedPromise);
  await assert.rejects(rejectedPromise, TypeError);

  await assert.rejects(
    client.classifyMove(flatRegions, null as unknown as number[][], 0, 0, EXCLUDED),
    TypeError,
  );
  assert.deepEqual(await client.loadShared(code), puzzle);
});

test("a shared board that exceeds the time limit resolves to null and the queue continues on a new worker", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    posted: LogicWorkerRequest[] = [];
    terminated = false;
    constructor() {
      super();
      workers.push(this);
    }
    postMessage(req: LogicWorkerRequest) {
      this.posted.push(req);
    }
    terminate() {
      this.terminated = true;
    }
    reply(res: LogicWorkerResponse) {
      this.dispatchEvent(new MessageEvent("message", { data: res }));
    }
  }
  setGlobal(t, "Worker", FakeWorker);
  const client = new LogicWorkerClient();

  const slow = client.loadShared(code);
  const next = client.loadShared(code);
  t.mock.timers.tick(SHARED_VERIFY_TIMEOUT_MS - 1);
  assert.equal(workers.length, 1);
  t.mock.timers.tick(1);
  assert.equal(await slow, null);
  assert.equal(workers[0].terminated, true);
  assert.equal(workers.length, 2);

  // The next request gets its own full time limit, and an answer in time stops the timer.
  assert.deepEqual(workers[1].posted.map((req) => req.kind), ["loadShared"]);
  t.mock.timers.tick(SHARED_VERIFY_TIMEOUT_MS - 1);
  workers[0].reply({ id: workers[1].posted[0].id, kind: "loadShared", puzzle: null });
  workers[1].reply({ id: workers[1].posted[0].id, kind: "loadShared", puzzle });
  assert.deepEqual(await next, puzzle);
  t.mock.timers.tick(SHARED_VERIFY_TIMEOUT_MS * 2);
  assert.equal(workers.length, 2);

  // Other request kinds never time out.
  const level = client.classifyMove(flatRegions, emptyBoard(), 0, solutionCols[0], PLACED);
  t.mock.timers.tick(SHARED_VERIFY_TIMEOUT_MS * 2);
  assert.equal(workers.length, 2);
  workers[1].reply({ id: workers[1].posted[1].id, kind: "classify", level: 1 });
  assert.equal(await level, 1);
});
