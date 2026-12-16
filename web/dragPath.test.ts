import { test } from "node:test";
import assert from "node:assert/strict";
import { cellsAlongDrag } from "./src/dragPath.ts";

function cells(from: [number, number], to: [number, number]) {
  return Array.from(cellsAlongDrag({ r: from[0], c: from[1] }, { r: to[0], c: to[1] }),
    ({ r, c }) => [r, c]);
}

test("fast drags fill horizontally, vertically and diagonally", () => {
  assert.deepEqual(cells([2, 1], [2, 5]), [[2, 2], [2, 3], [2, 4], [2, 5]]);
  assert.deepEqual(cells([3, 2], [0, 2]), [[2, 2], [1, 2], [0, 2]]);
  assert.deepEqual(cells([3, 2], [0, 5]), [[2, 3], [1, 4], [0, 5]]);
});

test("uneven slopes stay connected and repeated samples do not revisit the start", () => {
  assert.deepEqual(cells([2, 5], [4, 0]), [[2, 4], [3, 3], [3, 2], [4, 1], [4, 0]]);
  assert.deepEqual(cells([3, 4], [3, 4]), []);
});

test("all board endpoints are reached within the larger axis distance", () => {
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const result = cells([4, 4], [r, c]);
    assert.equal(result.length, Math.max(Math.abs(r - 4), Math.abs(c - 4)));
    if (r !== 4 || c !== 4) assert.deepEqual(result.at(-1), [r, c]);
  }
});
