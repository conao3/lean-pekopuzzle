import assert from "node:assert/strict";
import { test } from "node:test";
import { Pekopuzzle, type Pekopuzzle_ApiAction } from "./src/_lean/Pekopuzzle/Api.ts";
import {
  CUD_REGIONS,
  EXCLUDED,
  PASTEL_REGIONS,
  PLACED,
  SIZE,
  UNKNOWN,
  awardFromLevel,
  explainPlayerMove,
  findHumanHint,
  getActiveColorTheme,
  loadSharedPuzzle,
} from "./src/generator.ts";
import type { LastPlayerMove } from "./src/generator.ts";
import { describeAction, describeHint, describeMoveExplanation } from "./src/hints.ts";
import { UI_STRINGS } from "./src/i18n.ts";
import { LogicWorkerClient } from "./src/logicClient.ts";
import type { LogicWorkerRequest } from "./src/logicWorker.ts";

const { regionGrid, flatRegions, solutionCols } = loadSharedPuzzle(
  "ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0",
)!;
const position = [
  "200000200",
  "022202200",
  "022200200",
  "002220200",
  "002220200",
  "000000200",
  "002000200",
  "202022222",
  "222222122",
].map(row => [...row].map(Number));

function hint(state: number[][], maxLevel?: number) {
  const result = findHumanHint(regionGrid, flatRegions, state, solutionCols, maxLevel);
  assert.ok(result);
  return result;
}

function batch(level: number, state: number[][]) {
  return Pekopuzzle.findHintBatchFlat(SIZE, level, flatRegions, state.flat());
}

test("a six-cell Hall deduction beats a one-cell common conflict", () => {
  const smaller = hint(position, 3);
  assert.equal(smaller.kind, "deduction");
  assert.equal(smaller.action?.rule, "commonConflict");
  assert.deepEqual(smaller.targets, [[5, 8]]);
  const best = hint(position);
  assert.equal(best.action?.rule, "subsetExclusion");
  assert.deepEqual(best.targets, [[3, 0], [3, 5], [4, 0], [4, 5], [5, 0], [6, 0]]);
  assert.deepEqual(batch(4, position), batch(5, position));
  assert.deepEqual(Pekopuzzle.findHintFlat(SIZE, 5, flatRegions, position.flat()), best.action);
});

test("return no hint when the cap excludes all available deductions", () => {
  assert.equal(findHumanHint(regionGrid, flatRegions, position, solutionCols, 2), null);
});

test("the synchronous logic client respects the hint level cap", async () => {
  const client = new LogicWorkerClient();
  assert.deepEqual(
    await client.findHint(regionGrid, flatRegions, position, solutionCols),
    hint(position),
  );
  assert.deepEqual(
    await client.findHint(regionGrid, flatRegions, position, solutionCols, 3),
    hint(position, 3),
  );
  assert.equal(await client.findHint(regionGrid, flatRegions, position, solutionCols, 2), null);
});

test("the synchronous logic client caches only the latest move explanation until cleared", async () => {
  const client = new LogicWorkerClient();
  const move: LastPlayerMove = { r: 0, c: solutionCols[0], mark: EXCLUDED, prevState: position };
  const request = (lastMove: LastPlayerMove = move) =>
    client.explainMove(regionGrid, flatRegions, solutionCols, lastMove);

  const original = request();
  assert.equal(request({ ...move }), original);
  assert.equal((await original).kind, "mistakeX");
  assert.equal(request(), original);

  const changedMove = request({ ...move, r: 1, c: solutionCols[1] });
  assert.notEqual(changedMove, original);
  const restored = request();
  assert.notEqual(restored, original);
  assert.notEqual(restored, changedMove);

  const prevState = position.map(row => row.slice());
  prevState[0][0] = UNKNOWN;
  const changedState = { ...move, prevState };
  const latest = request(changedState);
  assert.notEqual(latest, restored);
  assert.equal(request(changedState), latest);

  client.clearHelpCache();
  assert.notEqual(request(changedState), latest);
});

test("the logic client reuses hint promises for the same puzzle, marks, and cap", async (t) => {
  class FakeWorker extends EventTarget {
    postMessage(req: Extract<LogicWorkerRequest, { kind: "hint" }>) {
      queueMicrotask(() => {
        const { id, kind, regionGrid, flatRegions, playerStateGrid, solutionCols, maxLevel } = req;
        const hint = findHumanHint(regionGrid, flatRegions, playerStateGrid, solutionCols, maxLevel);
        this.dispatchEvent(new MessageEvent("message", { data: { id, kind, hint } }));
      });
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", { configurable: true, value: FakeWorker });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else Reflect.deleteProperty(globalThis, "Worker");
  });

  const client = new LogicWorkerClient();
  const state = position.map(row => row.slice());
  const request = (marks: number[][], cap?: number) =>
    client.findHint(regionGrid, flatRegions, marks, solutionCols, cap);

  const original = request(state);
  assert.equal(request(state, 5), original);
  assert.deepEqual(await original, hint(position));
  assert.equal(request(state), original);

  const capped = request(state, 2);
  assert.notEqual(capped, original);
  assert.equal(request(state, 2), capped);
  assert.equal(await capped, null);
  assert.equal(request(state), original);
  assert.equal(request(state, 2), capped);

  state[0][solutionCols[0]] = EXCLUDED;
  const changed = request(state);
  assert.notEqual(changed, original);
  assert.equal((await changed)?.kind, "mistakeX");

  const restored = state.map(row => row.slice());
  restored[0][solutionCols[0]] = position[0][solutionCols[0]];
  const fresh = request(restored);
  assert.notEqual(fresh, original);
  assert.deepEqual(await fresh, await original);
  assert.equal(request(position), fresh);

  const mirroredRegions = regionGrid.map(row => row.slice().reverse());
  const mirroredSolution = solutionCols.map(c => SIZE - 1 - c);
  const mirrored = client.findHint(mirroredRegions, mirroredRegions.flat(), restored, mirroredSolution);
  assert.notEqual(mirrored, fresh);
  assert.equal((await mirrored)?.kind, "mistakeX");
});

test("recompute mixed Hall covers after each visible batch without counting marked cells twice", () => {
  const state = position.map(row => row.slice());
  for (const [rule, count] of [["subsetExclusion", 6], ["mixedHall", 4], ["placeSingle", 1]] as const) {
    const next = hint(state);
    assert.equal(next.action?.rule, rule);
    assert.equal(next.targets.length, count);
    assert.ok(next.kind === "deduction");
    const { targetRow, targetCol } = next.action;
    assert.ok(next.targets.some(([r, c]) => r === Number(targetRow) && c === Number(targetCol)));
    for (const [r, c] of next.targets) {
      assert.equal(state[r][c], UNKNOWN);
      if (rule === "placeSingle") {
        assert.equal(solutionCols[r], c);
        state[r][c] = PLACED;
      } else {
        assert.notEqual(solutionCols[r], c);
        state[r][c] = EXCLUDED;
      }
    }
  }
});

test("compare different placements within the same rule", () => {
  const state = regionGrid.map(row => row.map((): number => UNKNOWN));
  state[0][2] = PLACED;
  state[1][0] = PLACED;
  state[8][6] = PLACED;
  const best = hint(state);
  assert.equal(best.action?.rule, "excludeConflict");
  assert.deepEqual(best.premiseCells, [[1, 0]]);
  assert.equal(best.targets.length, 26);
});

// `position` with the solution cell (7, 3) placed: a five-cell conflict exclusion and the
// six-cell Hall batch of `position` are both visible.
function withConflict() {
  const state = position.map(row => row.slice());
  state[7][3] = PLACED;
  return state;
}
const conflictTargets = [[0, 3], [5, 3], [6, 3], [6, 4], [7, 1]];
const hallTargets = [[3, 0], [3, 5], [4, 0], [4, 5], [5, 0], [6, 0]];

function directLevels(state: number[][], cells: number[][]) {
  return cells.map(([r, c]) => Number(Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, state.flat(), r, c, EXCLUDED)));
}

test("a forced placement beats a conflict exclusion and a larger Lv2+ exclusion", () => {
  const state = withConflict();
  state[5][2] = EXCLUDED;
  assert.deepEqual(directLevels(state, conflictTargets), [1, 1, 1, 1, 1]);
  assert.deepEqual(directLevels(state, hallTargets), [4, 4, 4, 4, 4, 4]);
  for (const level of [1, 2, 3, 4, 5]) {
    const next = hint(state, level);
    assert.equal(next.action?.rule, "placeSingle");
    assert.deepEqual(next.targets, [[0, 2]]);
  }
});

test("without a forced placement a conflict exclusion beats a larger Lv2+ exclusion", () => {
  const state = withConflict();
  assert.deepEqual(directLevels(state, hallTargets), [4, 4, 4, 4, 4, 4]);
  for (const level of [1, 5]) {
    const next = hint(state, level);
    assert.equal(next.action?.rule, "excludeConflict");
    assert.deepEqual(next.premiseCells, [[7, 3]]);
    assert.deepEqual(next.targets, conflictTargets);
  }
});

test("place forced cells first on an open board", () => {
  const state = regionGrid.map(row => row.map(() => UNKNOWN));
  for (const level of [1, 2, 3, 5]) {
    const next = batch(level, state)!;
    assert.equal(next.action.rule, "placeSingle");
    assert.deepEqual(next.targets.map(t => [Number(t.row), Number(t.col)]), [[8, solutionCols[8]]]);
  }
  const singles = regionGrid.map((row, r) => row.map((_, c) => solutionCols[r] === c ? UNKNOWN : EXCLUDED));
  assert.equal(hint(singles).action?.rule, "placeSingle");
});

test("prefer the simpler rule on a tie between Lv2+ exclusions", () => {
  // Region 0 is the diagonal pair (0, 0), (1, 1). Row 2 and region 0 both justify a
  // common-neighbor batch and a common-conflict batch of the same two cells.
  const regions = [0, 1, 1, 1, 2, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  const state = Array(16).fill(UNKNOWN);
  state[2] = EXCLUDED;
  state[8] = EXCLUDED;
  assert.equal(Pekopuzzle.findHintBatchFlat(4, 2, regions, state), null);
  for (const level of [3, 4, 5]) {
    const next = Pekopuzzle.findHintBatchFlat(4, level, regions, state)!;
    assert.equal(next.action.rule, "commonNeighbor");
    assert.deepEqual(next.targets.map(t => [Number(t.row), Number(t.col)]), [[1, 2], [3, 2]]);
  }
});

test("correct a mistaken cross before suggesting any deduction", () => {
  const state = position.map(row => row.slice());
  state[0][solutionCols[0]] = EXCLUDED;
  const result = hint(state, 3);
  assert.equal(result.kind, "mistakeX");
  assert.deepEqual(result.targets, [[0, solutionCols[0]]]);
});

test("correct a mistaken cross before a forced placement", () => {
  const state = withConflict();
  state[5][2] = EXCLUDED;
  state[5][solutionCols[5]] = EXCLUDED;
  assert.equal(batch(5, state)!.action.rule, "placeSingle");
  for (const level of [1, 5]) {
    const result = hint(state, level);
    assert.equal(result.kind, "mistakeX");
    assert.deepEqual(result.targets, [[5, solutionCols[5]]]);
  }
});

test("placing over a cross earns the same level as placing on an empty cell", async () => {
  const client = new LogicWorkerClient();
  const r = 0, c = solutionCols[r];
  for (const previous of [UNKNOWN, EXCLUDED]) {
    const prevState = regionGrid.map(row => row.map((): number => UNKNOWN));
    prevState[r][c] = previous;
    const level = await client.classifyMove(flatRegions, prevState, r, c, PLACED);
    const explanation = await client.explainMove(regionGrid, flatRegions, solutionCols, {
      r, c, mark: PLACED, prevState,
    });
    assert.equal(level, 5);
    assert.equal(level, explanation.level);
    assert.equal(awardFromLevel(level, PLACED).points, 100);
    assert.equal(prevState[r][c], previous);
  }
});

test("unproven placements receive no deduction points", () => {
  // Four row-shaped regions admit two solutions, including one with a piece at (0, 1).
  const regions = Array.from({ length: 16 }, (_, i) => Math.floor(i / 4));
  const marks = Array(16).fill(UNKNOWN);
  const level = Number(Pekopuzzle.classifyMoveFlat(4, regions, marks, 0, 1, PLACED));
  assert.equal(level, 0);
  assert.equal(awardFromLevel(level, PLACED).points, 0);
});

test("hint formatters accept an explicit colorTheme without mutating global theme state", () => {
  assert.equal(getActiveColorTheme(), "pastel");
  assert.deepEqual(
    PASTEL_REGIONS.map(r => r.name),
    [...UI_STRINGS.en.regionNames.pastel],
  );
  assert.deepEqual(
    CUD_REGIONS.map(r => r.name),
    [...UI_STRINGS.en.regionNames.cud],
  );

  // Region 8 is "Pink" / "ピンク" in pastel, and "Ivory" / "クリーム" in CUD.
  const forcedAction: Pekopuzzle_ApiAction = {
    level: 1n,
    rule: "placeSingle",
    targetRow: 0n,
    targetCol: 0n,
    fromRow: 0n,
    fromCol: 0n,
    groups1: [{ kind: "region", idx: 8n, idx2: 0n }],
    groups2: [],
  };
  const forcedHint = {
    kind: "deduction" as const,
    action: forcedAction,
    targets: [[0, 0]] as [[number, number]],
    premiseCells: [],
    scopeCells: [],
  };

  assert.match(describeHint(forcedHint, regionGrid, "en", "pastel").message, /Pink region/);
  assert.match(describeHint(forcedHint, regionGrid, "en", "cud").message, /Ivory region/);
  assert.match(describeHint(forcedHint, regionGrid, "ja", "pastel").message, /ピンクエリア/);
  assert.match(describeHint(forcedHint, regionGrid, "ja", "cud").message, /クリームエリア/);
  assert.equal(getActiveColorTheme(), "pastel");

  // Same-region conflict at a cell belonging to region 3 ("Lime"/"黄緑" vs "Green"/"緑").
  const grid3 = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(3));
  const conflictAction: Pekopuzzle_ApiAction = {
    level: 1n,
    rule: "excludeConflict",
    targetRow: 0n,
    targetCol: 4n,
    fromRow: 4n,
    fromCol: 0n,
    groups1: [],
    groups2: [],
  };
  assert.match(describeAction(conflictAction, grid3, undefined, "en", 1, "pastel").message, /Lime region/);
  assert.match(describeAction(conflictAction, grid3, undefined, "en", 1, "cud").message, /Green region/);
  assert.match(describeAction(conflictAction, grid3, undefined, "ja", 1, "pastel").message, /黄緑エリア/);
  assert.match(describeAction(conflictAction, grid3, undefined, "ja", 1, "cud").message, /緑エリア/);

  // Move explanation uses the passed colorTheme for both direct and chain descriptions.
  const prevState = regionGrid.map(row => row.map((): number => UNKNOWN));
  const move: LastPlayerMove = { r: 0, c: solutionCols[0], mark: PLACED, prevState };
  const exp = explainPlayerMove(regionGrid, flatRegions, solutionCols, move);
  const pastelExp = describeMoveExplanation(exp, regionGrid, "en", "pastel");
  const cudExp = describeMoveExplanation(exp, regionGrid, "en", "cud");
  assert.notDeepEqual(pastelExp.steps, cudExp.steps);
  assert.equal(getActiveColorTheme(), "pastel");
});
