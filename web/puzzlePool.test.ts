import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_WAIT_MS, PuzzlePool } from "./src/puzzlePool.ts";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import { DIFFICULTY_CONFIG, SIZE, loadSharedPuzzle, type Difficulty } from "./src/generator.ts";

test("without a worker each tier cycles through distinct verified puzzles", async () => {
  const pool = new PuzzlePool();
  for (const diff of Object.keys(DIFFICULTY_CONFIG) as Difficulty[]) {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const puzzle = await pool.take(diff);
      assert.equal(puzzle.difficulty, diff);
      assert.equal(puzzle.maxLevelUsed, DIFFICULTY_CONFIG[diff].maxLevel);
      if (puzzle.maxLevelUsed >= 4) {
        assert.equal(Pekopuzzle.mayRequireHallFlat(SIZE, puzzle.maxLevelUsed, puzzle.flatRegions), true);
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
    terminate() { this.stopped = true; }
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
  const next = pool.take("easy");
  workers[1].dispatchEvent(new Event("error"));
  assert.equal((await next).difficulty, "easy");
});

interface PostedRequest {
  id: number;
  difficulty: Difficulty;
}

function installFakeWorker(t: { after: (fn: () => void) => void }) {
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    requests: PostedRequest[] = [];
    constructor() {
      super();
      workers.push(this);
    }
    terminate() {}
    postMessage(req: PostedRequest) { this.requests.push(req); }
    respond() {
      const req = this.requests.shift()!;
      const puzzle = loadSharedPuzzle("ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0")!;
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

test("pekora waits 4 seconds and other tiers wait 2.5 seconds before using a reserve", async (t) => {
  assert.deepEqual(MAX_WAIT_MS, { peko: 2500, easy: 2500, normal: 2500, hard: 2500, pekora: 4000 });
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
  assert.deepEqual(worker.requests.map(req => req.difficulty), ["pekora"]);
  worker.respond();
  assert.equal(worker.requests.length, 0);

  await pool.take("easy");
  assert.ok(pool.hasCached("pekora"));
  assert.deepEqual(worker.requests.map(req => req.difficulty), ["easy"]);
});
