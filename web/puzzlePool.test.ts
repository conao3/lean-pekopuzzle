import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_WAIT_MS, PuzzlePool, RESERVE } from "./src/puzzlePool.ts";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import { DIFFICULTY_CONFIG, SIZE, loadSharedPuzzle, type Difficulty } from "./src/generator.ts";

test("all 15 reserve boards decode and verify at their expected difficulty", () => {
  const diffs = Object.keys(DIFFICULTY_CONFIG) as Difficulty[];
  let total = 0;
  for (const diff of diffs) {
    const { minLevel, maxLevel } = DIFFICULTY_CONFIG[diff];
    assert.equal(RESERVE[diff].length, 3, `Expected 3 reserve boards for ${diff}`);
    for (const code of RESERVE[diff]) {
      const puzzle = loadSharedPuzzle(code);
      assert.ok(puzzle, `Failed to decode reserve board ${code} for ${diff}`);
      assert.equal(puzzle.difficulty, diff);
      assert.ok(
        puzzle.maxLevelUsed >= minLevel && puzzle.maxLevelUsed <= maxLevel,
        `Reserve board ${code} for ${diff} used Lv${puzzle.maxLevelUsed}`,
      );
      assert.equal(
        Pekopuzzle.isValidSolutionFlat(SIZE, puzzle.flatRegions, puzzle.solutionCols),
        true,
      );
      total++;
    }
  }
  assert.equal(total, 15);
});

test("without a worker each tier cycles through distinct verified puzzles", async () => {
  const pool = new PuzzlePool();
  for (const diff of Object.keys(DIFFICULTY_CONFIG) as Difficulty[]) {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const puzzle = await pool.take(diff);
      assert.equal(puzzle.difficulty, diff);
      assert.equal(puzzle.maxLevelUsed, DIFFICULTY_CONFIG[diff].maxLevel);
      if (puzzle.maxLevelUsed >= 4) {
        assert.equal(
          Pekopuzzle.mayRequireHallFlat(SIZE, puzzle.maxLevelUsed, puzzle.flatRegions),
          true,
        );
      } else {
        assert.equal(Pekopuzzle.mayRequireHallFlat(SIZE, 4, puzzle.flatRegions), false);
      }
      seen.add(puzzle.flatRegions.join(""));
    }
    assert.equal(seen.size, 3);
  }
});

test("requests preempt background generation and recover from timeouts and worker errors", async (t) => {
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    stopped = false;
    constructor() {
      super();
      workers.push(this);
    }
    terminate() {
      this.stopped = true;
    }
    postMessage() {}
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", { configurable: true, value: FakeWorker });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else Reflect.deleteProperty(globalThis, "Worker");
  });
  const pool = new PuzzlePool();
  pool.warmAll("pekora");
  const request = pool.take("easy");
  assert.ok(workers[0].stopped);
  assert.equal((await request).difficulty, "easy");
  const activeWorker = workers[workers.length - 1];
  const next = pool.take("easy");
  activeWorker.dispatchEvent(new Event("error"));
  assert.equal((await next).difficulty, "easy");
});

interface PostedRequest {
  id: number;
  difficulty: Difficulty;
}

function installFakeWorker(t: { after: (fn: () => void) => void }) {
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    stopped = false;
    requests: PostedRequest[] = [];
    constructor() {
      super();
      workers.push(this);
    }
    terminate() {
      this.stopped = true;
    }
    postMessage(req: PostedRequest) {
      this.requests.push(req);
    }
    respond() {
      const req = this.requests.shift()!;
      const puzzle = loadSharedPuzzle(RESERVE[req.difficulty][0])!;
      this.dispatchEvent(new MessageEvent("message", { data: { ...req, puzzle } }));
      return req.difficulty;
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", { configurable: true, value: FakeWorker });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else Reflect.deleteProperty(globalThis, "Worker");
  });
  return workers;
}

test("switching difficulty with an active waiter immediately preempts the worker and serves the new request first", async (t) => {
  const workers = installFakeWorker(t);
  const pool = new PuzzlePool();

  const pekoraPromise = pool.take("pekora");
  assert.equal(workers.length, 1);
  assert.deepEqual(
    workers[0].requests.map((r) => r.difficulty),
    ["pekora"],
  );

  // Switching to easy while pekora is still waiting must preempt workers[0] immediately.
  const easyPromise = pool.take("easy");
  assert.equal(workers[0].stopped, true);
  assert.equal(workers.length, 2);
  assert.deepEqual(
    workers[1].requests.map((r) => r.difficulty),
    ["easy"],
  );

  // A stale response with mismatched request ID must be ignored.
  const stalePuzzle = loadSharedPuzzle(RESERVE.hard[0])!;
  workers[1].dispatchEvent(
    new MessageEvent("message", {
      data: { id: 9999, difficulty: "easy", puzzle: stalePuzzle },
    }),
  );

  assert.equal(workers[1].respond(), "easy");
  assert.equal((await easyPromise).difficulty, "easy");

  // After serving easy, the new worker automatically picks up the remaining pekora waiter.
  assert.deepEqual(
    workers[1].requests.map((r) => r.difficulty),
    ["pekora"],
  );
  assert.equal(workers[1].respond(), "pekora");
  assert.equal((await pekoraPromise).difficulty, "pekora");
});

test("timeout restarts a stuck worker and messageerror respawns up to the retry limit", async (t) => {
  const workers = installFakeWorker(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pool = new PuzzlePool();

  const first = pool.take("pekora");
  assert.equal(workers.length, 1);
  assert.equal(workers[0].stopped, false);

  t.mock.timers.tick(MAX_WAIT_MS.pekora);
  assert.equal((await first).difficulty, "pekora");
  assert.equal(workers[0].stopped, true);
  assert.equal(workers.length, 2);
  assert.equal(workers[1].requests[0]?.difficulty, "pekora");

  // The restarted worker responds immediately so subsequent takes do not block on timeout.
  workers[1].respond();
  assert.equal(pool.hasCached("pekora"), true);
  assert.equal((await pool.take("pekora")).difficulty, "pekora");

  // Triggering messageerror flushes pending waiters and respawns up to 2 times.
  const req1 = pool.take("hard");
  const w1 = workers[workers.length - 1];
  w1.dispatchEvent(new MessageEvent("messageerror"));
  assert.equal((await req1).difficulty, "hard");
  assert.equal(w1.stopped, true);

  const req2 = pool.take("hard");
  const w2 = workers[workers.length - 1];
  assert.notEqual(w2, w1);
  w2.dispatchEvent(new Event("error"));
  assert.equal((await req2).difficulty, "hard");
  assert.equal(w2.stopped, true);

  const req3 = pool.take("hard");
  const w3 = workers[workers.length - 1];
  assert.notEqual(w3, w2);
  const countBeforeFinalCrash = workers.length;
  w3.dispatchEvent(new Event("error"));
  assert.equal((await req3).difficulty, "hard");
  assert.equal(w3.stopped, true);
  assert.equal(workers.length, countBeforeFinalCrash);
});

test("pekora waits 4 seconds and other tiers wait 2.5 seconds before using a reserve", async (t) => {
  assert.deepEqual(MAX_WAIT_MS, {
    peko: 2500,
    easy: 2500,
    normal: 2500,
    hard: 2500,
    pekora: 4000,
  });
  installFakeWorker(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const diff of Object.keys(DIFFICULTY_CONFIG) as Difficulty[]) {
    const pool = new PuzzlePool();
    let resolved = false;
    const request = pool.take(diff).then((puzzle) => {
      resolved = true;
      return puzzle;
    });
    t.mock.timers.tick(MAX_WAIT_MS[diff] - 1);
    await Promise.resolve();
    assert.equal(resolved, false, diff);
    t.mock.timers.tick(1);
    assert.equal((await request).difficulty, diff);
    assert.equal(resolved, true);
  }
});

test("prefetch two pekora puzzles after one puzzle for every tier", async (t) => {
  const workers = installFakeWorker(t);
  const pool = new PuzzlePool();
  pool.warmAll("pekora");
  const worker = workers[0];
  const order: Difficulty[] = [];
  while (worker.requests.length > 0) order.push(worker.respond());
  assert.deepEqual(order, ["pekora", "normal", "peko", "easy", "hard", "pekora"]);

  assert.equal((await pool.take("pekora")).difficulty, "pekora");
  assert.ok(pool.hasCached("pekora"));
  assert.deepEqual(
    worker.requests.map((req) => req.difficulty),
    ["pekora"],
  );
  worker.respond();
  assert.equal(worker.requests.length, 0);

  await pool.take("easy");
  assert.ok(pool.hasCached("pekora"));
  assert.deepEqual(
    worker.requests.map((req) => req.difficulty),
    ["easy"],
  );
});
