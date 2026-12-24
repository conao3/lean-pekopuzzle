import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HISTORY_LIMIT, MoveHistory } from "./src/moveHistory.ts";

test("undo and redo restore entire moves, including multi-cell changes", () => {
  const history = new MoveHistory<number[]>();
  const empty = [0, 0, 0];
  const crossed = [2, 2, 0];
  const placed = [2, 2, 1];
  history.record(empty);
  history.record(crossed);
  assert.deepEqual(history.undo(placed), crossed);
  assert.deepEqual(history.undo(crossed), empty);
  assert.equal(history.undo(empty), undefined);
  assert.deepEqual(history.redo(empty), crossed);
  assert.deepEqual(history.redo(crossed), placed);
  assert.equal(history.redo(placed), undefined);
  assert.deepEqual(history.undo(placed), crossed);
});

test("a new move discards redo and reset forgets the attempt", () => {
  const history = new MoveHistory<number>();
  history.record(0);
  history.undo(1);
  assert.ok(history.canRedo);
  history.record(0);
  assert.ok(!history.canRedo);
  history.undo(2);
  history.reset();
  assert.ok(!history.canUndo);
  assert.ok(!history.canRedo);
});

test("history retains only the most recent snapshots", () => {
  const history = new MoveHistory<number>(2);
  for (let i = 0; i < 3; i++) history.record(i);
  assert.equal(history.undo(3), 2);
  assert.equal(history.undo(2), 1);
  assert.equal(history.undo(1), undefined);
});

test("the default history undoes 500 moves", () => {
  assert.equal(DEFAULT_HISTORY_LIMIT, 500);
  const history = new MoveHistory<number>();
  for (let i = 0; i <= 500; i++) history.record(i);
  let current = 501;
  for (let i = 500; i >= 1; i--) {
    assert.equal(history.undo(current), i);
    current = i;
  }
  assert.equal(history.undo(current), undefined);
  for (let i = 2; i <= 501; i++) assert.equal(history.redo(i - 1), i);
  assert.equal(history.redo(501), undefined);
});
