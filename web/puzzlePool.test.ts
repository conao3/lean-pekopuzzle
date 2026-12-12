import { test } from "node:test";
import assert from "node:assert/strict";
import { PuzzlePool } from "./src/puzzlePool.ts";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import { DIFFICULTY_CONFIG, SIZE, type Difficulty } from "./src/generator.ts";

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
