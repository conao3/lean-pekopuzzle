import assert from "node:assert/strict";
import { test } from "node:test";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import { EXCLUDED, PLACED, SIZE, UNKNOWN, loadSharedPuzzle } from "./src/generator.ts";
import {
  ASSIST_TIMING,
  AutoAssistSequencer,
  findBasicAutoPlaceStep,
  groupCellsOf,
  relayControlPoint,
  relayDurationMs,
  type AutoAssistHost,
  type AutoExcludeWave,
  type AutoPlaceStep,
} from "./src/autoAssist.ts";

type Grid = number[][];

function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(UNKNOWN));
}

function regionsFrom(fn: (r: number, c: number) => number): Grid {
  return Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => fn(r, c)));
}

function basic(regions: Grid, state: Grid) {
  const act = Pekopuzzle.findBasicAutoPlaceFlat(SIZE, regions.flat(), state.flat());
  if (!act) return null;
  return {
    level: Number(act.level),
    rule: act.rule,
    target: [Number(act.targetRow), Number(act.targetCol)],
    groups: act.groups1.map(g => [g.kind, Number(g.idx)]),
  };
}

function conflicts(regions: Grid, p: [number, number], q: [number, number]): boolean {
  if (p[0] === q[0] && p[1] === q[1]) return false;
  return (
    p[0] === q[0] ||
    p[1] === q[1] ||
    regions[p[0]][p[1]] === regions[q[0]][q[1]] ||
    (Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1)
  );
}

// Test fixture only: mark every unknown cell that conflicts with a placed cell with x.
function withConflictCrosses(regions: Grid, state: Grid): Grid {
  const next = state.map(row => row.slice());
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state[r][c] !== PLACED) continue;
      for (let rr = 0; rr < SIZE; rr++) {
        for (let cc = 0; cc < SIZE; cc++) {
          if (next[rr][cc] === UNKNOWN && conflicts(regions, [r, c], [rr, cc])) next[rr][cc] = EXCLUDED;
        }
      }
    }
  }
  return next;
}

// Region 0 is the single cell (0, 0); rows 0 and 1 share region 1; row r >= 2 is region r.
const singleCellRegions = regionsFrom((r, c) => (r === 0 && c === 0 ? 0 : r <= 1 ? 1 : r));

// Region 0 = {(4,4), (4,6)} and region 8 = {(5,7), (7,1)}; the other cells are row bands.
const chainRegions = regionsFrom((r, c) => {
  if (r === 4 && (c === 4 || c === 6)) return 0;
  if ((r === 5 && c === 7) || (r === 7 && c === 1)) return 8;
  return [1, 1, 2, 2, 3, 4, 5, 6, 7][r];
});

test("a single-cell region forces its Pekora on an empty board", () => {
  const found = basic(singleCellRegions, emptyGrid());
  assert.deepEqual(found, { level: 1, rule: "placeSingle", target: [0, 0], groups: [["region", 0]] });
});

test("groups that already hold a Pekora are ignored", () => {
  const state = emptyGrid();
  state[0][0] = PLACED;
  assert.equal(basic(singleCellRegions, state), null);
});

test("a row narrowed to one cell by explicit x forces that cell and reports the row", () => {
  const rowRegions = regionsFrom(r => r);
  const state = emptyGrid();
  for (let c = 0; c < 8; c++) state[3][c] = EXCLUDED;
  assert.deepEqual(basic(rowRegions, state), { level: 1, rule: "placeSingle", target: [3, 8], groups: [["row", 3]] });
});

test("a column narrowed to one cell by explicit x forces that cell and reports the column", () => {
  const rowRegions = regionsFrom(r => r);
  const state = emptyGrid();
  for (let r = 1; r < SIZE; r++) state[r][5] = EXCLUDED;
  assert.deepEqual(basic(rowRegions, state), { level: 1, rule: "placeSingle", target: [0, 5], groups: [["col", 5]] });
});

test("conflicts with placed Pekoras count as x without any x on the board", () => {
  const state = emptyGrid();
  state[3][3] = PLACED;
  const found = basic(chainRegions, state);
  assert.deepEqual(found, { level: 1, rule: "placeSingle", target: [4, 6], groups: [["region", 0]] });

  // Same answer once the conflict x marks are explicit, and the move scores as Lv1.
  const explicit = withConflictCrosses(chainRegions, state);
  assert.deepEqual(basic(chainRegions, explicit), found);
  assert.equal(Number(Pekopuzzle.classifyMoveFlat(SIZE, chainRegions.flat(), explicit.flat(), 4, 6, 1)), 1);
});

test("basic-rule placements chain from one Pekora to the next", () => {
  const state = emptyGrid();
  state[3][3] = PLACED;
  state[4][6] = PLACED;
  assert.deepEqual(basic(chainRegions, state), { level: 1, rule: "placeSingle", target: [7, 1], groups: [["region", 8]] });
});

const shared = loadSharedPuzzle("ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0")!;

test("no Auto Pekora when only Lv2 and higher deductions remain", () => {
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
  assert.equal(basic(shared.regionGrid, position), null);
  const hint = Pekopuzzle.findHintFlat(SIZE, 5, shared.flatRegions, position.flat());
  assert.ok(hint && Number(hint.level) >= 2);
});

test("a Peko board is solved from empty by Auto Pekora alone, always on the solution", () => {
  // Lv1-only puzzle (Peko difficulty)
  const peko = loadSharedPuzzle("AVIch6heuXZR8Qi6FEIZ5KLQkOC8WMTicoNLOqUL2mdP")!;
  assert.equal(peko.maxLevelUsed, 1);
  const state = emptyGrid();
  let steps = 0;
  for (;;) {
    const step = findBasicAutoPlaceStep(peko.flatRegions, state, peko.solutionCols);
    if (!step) break;
    assert.equal(peko.solutionCols[step.r], step.c);
    assert.ok(groupCellsOf(peko.regionGrid, step.group).some(cell => cell.r === step.r && cell.c === step.c));
    state[step.r][step.c] = PLACED;
    steps += 1;
  }
  assert.equal(steps, SIZE);
  for (let r = 0; r < SIZE; r++) assert.equal(state[r][peko.solutionCols[r]], PLACED);
});

test("a mistaken x never leads to a wrong Auto Pekora", () => {
  const { flatRegions, solutionCols } = shared;
  const state = emptyGrid();
  const wrongCol = (solutionCols[0] + 4) % SIZE;
  for (let c = 0; c < SIZE; c++) if (c !== wrongCol) state[0][c] = EXCLUDED;
  // Lean only reasons about the visible marks, so row 0 forces the wrong cell...
  assert.deepEqual(basic(shared.regionGrid, state)?.target, [0, wrongCol]);
  // ...and the solution guard refuses it (the chain stops until the x is fixed).
  assert.equal(findBasicAutoPlaceStep(flatRegions, state, solutionCols), null);
});

// ---------- Sequencer with a fake clock ----------

interface FakeOptions {
  steps: AutoPlaceStep[];
  autoExclude?: boolean;
  autoPlace?: boolean;
  clearAfter?: number;
  waveDelays?: number[];
}

function fakeHost(opts: FakeOptions) {
  const log: string[] = [];
  const landings: { at: number; r: number; c: number; index: number; animate: boolean }[] = [];
  const cues: { at: number; leadMs: number; index: number }[] = [];
  const finishes: { placed: number; cleared: boolean; animated: boolean }[] = [];
  let now = 0;
  let next = 0;
  let placed = 0;
  const host: AutoAssistHost = {
    autoExclude: () => opts.autoExclude ?? true,
    autoPlace: () => opts.autoPlace ?? true,
    canContinue: () => true,
    findStep: () => opts.steps[next] ?? null,
    collectWaves: (r, c): AutoExcludeWave[] => {
      log.push(`waves ${r},${c}`);
      return (opts.waveDelays ?? [0, 29, 60]).map(delayMs => ({ delayMs, cells: [{ r, c }] }));
    },
    applyWaves: (waves, elapsed) => {
      while (waves.length && waves[0].delayMs <= elapsed) waves.shift();
    },
    cueStep: (step, index, prev, at, leadMs) => {
      cues.push({ at, leadMs, index });
      log.push(`cue ${index} ${step.r},${step.c} from ${prev ? `${prev.r},${prev.c}` : "-"}`);
    },
    updateCue: () => {},
    landStep: (step, index, animate) => {
      next += 1;
      placed += 1;
      landings.push({ at: now, r: step.r, c: step.c, index, animate });
      return true;
    },
    isCleared: () => opts.clearAfter !== undefined && placed >= opts.clearAfter,
    finish: result => finishes.push(result),
  };
  return {
    host,
    log,
    landings,
    cues,
    finishes,
    setNow: (t: number) => {
      now = t;
    },
  };
}

function runFrames(seq: AutoAssistSequencer, fake: ReturnType<typeof fakeHost>, frameMs: number, maxMs = 20000) {
  for (let t = 0; t <= maxMs; t += frameMs) {
    fake.setNow(t);
    if (!seq.tick(t)) return t;
  }
  throw new Error("sequencer did not finish");
}

const step = (r: number, c: number): AutoPlaceStep => ({ r, c, group: { kind: "row", idx: r } });
const T = ASSIST_TIMING;

test("chain steps land one at a time, each after the previous landing and wave", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4), step(6, 7)] });
  const seq = new AutoAssistSequencer(fake.host);
  assert.ok(seq.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: T.manualPopMs, prev: { r: 0, c: 0 } }, 0));
  runFrames(seq, fake, 16);
  assert.equal(fake.landings.length, 3);
  const waveSpan = 60 + T.waveTailMs;
  const path = [{ r: 0, c: 0 }, ...fake.landings];
  // Each relay lead is the distance-aware travel time from the previous Pekora.
  assert.deepEqual(
    fake.cues.map(c => c.leadMs),
    fake.landings.map((l, i) => relayDurationMs(path[i], l)),
  );
  // First landing: after the manual pop and its wave, then the relay lead.
  assert.ok(fake.landings[0].at >= Math.max(T.manualPopMs, waveSpan) + fake.cues[0].leadMs);
  for (let i = 1; i < fake.landings.length; i++) {
    const gap = fake.landings[i].at - fake.landings[i - 1].at;
    assert.ok(gap >= T.placeMs + waveSpan + fake.cues[i].leadMs, `gap ${gap}`);
    // The next cue (and its landing) starts only after the previous landing animation ends.
    assert.ok(fake.cues[i].at >= fake.landings[i - 1].at + T.placeMs, `cue ${i} at ${fake.cues[i].at}`);
  }
  assert.deepEqual(fake.log, [
    "waves 0,0",
    "cue 1 1,1 from 0,0",
    "waves 1,1",
    "cue 2 3,4 from 1,1",
    "waves 3,4",
    "cue 3 6,7 from 3,4",
    "waves 6,7",
  ]);
  assert.deepEqual(fake.finishes, [{ placed: 3, cleared: false, animated: true }]);
  assert.equal(seq.active, false);
});

test("a long frame delays the chain but never lands two Pekoras together", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4)], autoExclude: false });
  const seq = new AutoAssistSequencer(fake.host);
  assert.ok(seq.start({ chain: true, holdMs: T.crossLeadMs }, 0));
  for (const t of [0, 5000, 5001, 10000, 10001, 15000, 20000, 25000, 30000]) {
    fake.setNow(t);
    seq.tick(t);
  }
  assert.equal(fake.landings.length, 2);
  assert.notEqual(fake.landings[0].at, fake.landings[1].at);
  assert.equal(seq.active, false);
});

test("the ninth Pekora skips Auto x and finishes as cleared after its landing", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4)], clearAfter: 2 });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: T.crossLeadMs }, 0);
  const end = runFrames(seq, fake, 10);
  assert.deepEqual(fake.log, ["cue 1 1,1 from -", "waves 1,1", "cue 2 3,4 from 1,1"]);
  assert.ok(end >= fake.landings[1].at + T.placeMs);
  assert.deepEqual(fake.finishes, [{ placed: 2, cleared: true, animated: true }]);
});

test("flush completes waves and every remaining step at once, finishing a single time", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4), step(6, 7)] });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: T.manualPopMs, prev: { r: 0, c: 0 } }, 0);
  fake.setNow(400);
  seq.tick(400);
  fake.setNow(700);
  seq.tick(700);
  fake.setNow(1000);
  seq.tick(1000);
  assert.equal(fake.landings.length, 1);
  seq.flush();
  assert.equal(fake.landings.length, 3);
  assert.deepEqual(fake.landings.map(l => l.animate), [true, false, false]);
  assert.deepEqual(fake.finishes, [{ placed: 3, cleared: false, animated: false }]);
  assert.equal(seq.active, false);
  seq.flush();
  assert.equal(fake.finishes.length, 1);
});

test("flush during a cue lands that step without animation", () => {
  const fake = fakeHost({ steps: [step(1, 1)], autoExclude: false });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: 0 }, 0);
  fake.setNow(0);
  seq.tick(0);
  assert.equal(fake.landings.length, 0);
  seq.flush();
  assert.deepEqual(fake.landings.map(l => [l.r, l.c, l.animate]), [[1, 1, false]]);
});

test("cancel drops the run without placing or finishing", () => {
  const fake = fakeHost({ steps: [step(1, 1)] });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: 0 }, 0);
  seq.tick(0);
  seq.cancel();
  assert.equal(seq.active, false);
  assert.equal(seq.tick(1000), false);
  seq.flush();
  assert.equal(fake.landings.length, 0);
  assert.equal(fake.finishes.length, 0);
});

test("nothing starts when no option applies or no step is forced", () => {
  const none = fakeHost({ steps: [] });
  const seq = new AutoAssistSequencer(none.host);
  assert.equal(seq.start({ chain: true, holdMs: 0 }, 0), false);
  assert.equal(seq.active, false);
  const off = fakeHost({ steps: [step(1, 1)], autoPlace: false, autoExclude: false });
  const seq2 = new AutoAssistSequencer(off.host);
  assert.equal(seq2.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: 0 }, 0), false);
  // Idle flush is a no-op: it must never place Pekoras on its own.
  seq2.flush();
  assert.equal(off.landings.length, 0);
  assert.equal(off.finishes.length, 0);
});

test("turning Auto Pekora off mid-run stops before the next step", () => {
  let autoPlace = true;
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4)], autoExclude: false });
  fake.host.autoPlace = () => autoPlace;
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: 0 }, 0);
  for (let t = 0; t < 2000 && seq.active; t += 16) {
    fake.setNow(t);
    seq.tick(t);
    if (fake.landings.length === 1) autoPlace = false;
  }
  assert.equal(fake.landings.length, 1);
  assert.deepEqual(fake.finishes, [{ placed: 1, cleared: false, animated: true }]);
});

test("relay duration grows smoothly with distance between its bounds", () => {
  const o = { r: 0, c: 0 };
  assert.equal(relayDurationMs(o, { r: 0, c: 1 }), T.relayMinMs);
  assert.equal(relayDurationMs(o, { r: 1, c: 0 }), T.relayMinMs);
  assert.equal(relayDurationMs(o, { r: SIZE - 1, c: SIZE - 1 }), T.relayMaxMs);
  // Symmetric, and never shorter for a farther cell.
  assert.equal(relayDurationMs({ r: 3, c: 5 }, { r: 7, c: 1 }), relayDurationMs({ r: 7, c: 1 }, { r: 3, c: 5 }));
  const cells = Array.from({ length: SIZE * SIZE }, (_, i) => ({ r: Math.floor(i / SIZE), c: i % SIZE })).filter(
    p => p.r || p.c,
  );
  cells.sort((a, b) => Math.hypot(a.r, a.c) - Math.hypot(b.r, b.c));
  for (let i = 1; i < cells.length; i++) {
    const d = relayDurationMs(o, cells[i]);
    assert.ok(d >= relayDurationMs(o, cells[i - 1]));
    assert.ok(d >= T.relayMinMs && d <= T.relayMaxMs);
  }
});

test("relay arcs bow off the straight line and stay on the board", () => {
  for (const [a, b] of [
    [{ r: 2, c: 1 }, { r: 2, c: 7 }],
    [{ r: 0, c: 4 }, { r: 8, c: 4 }],
    [{ r: 8, c: 8 }, { r: 0, c: 0 }],
    [{ r: 4, c: 4 }, { r: 5, c: 5 }],
  ]) {
    for (const index of [1, 2]) {
      const p = relayControlPoint(a, b, index);
      assert.ok(p.x >= 0 && p.x <= SIZE && p.y >= 0 && p.y <= SIZE);
      const mx = (a.c + b.c) / 2 + 0.5;
      const my = (a.r + b.r) / 2 + 0.5;
      assert.ok(Math.hypot(p.x - mx, p.y - my) > 0.1);
    }
  }
  // Horizontal hops bow upward; the bow depth alternates by chain index.
  const h1 = relayControlPoint({ r: 4, c: 1 }, { r: 4, c: 6 }, 1);
  const h2 = relayControlPoint({ r: 4, c: 1 }, { r: 4, c: 6 }, 2);
  assert.ok(h1.y < 4.5 && h2.y < 4.5);
  assert.notEqual(h1.y, h2.y);
});

test("a far hop never lets the next landing start before the previous landing ends", () => {
  const fake = fakeHost({ steps: [step(0, 0), step(8, 8), step(0, 8)], autoExclude: false });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: T.crossLeadMs }, 0);
  runFrames(seq, fake, 7);
  assert.equal(fake.landings.length, 3);
  assert.equal(fake.cues[0].leadMs, T.cueMs);
  assert.equal(fake.cues[1].leadMs, T.relayMaxMs);
  for (let i = 1; i < fake.landings.length; i++) {
    assert.ok(fake.cues[i].at >= fake.landings[i - 1].at + T.placeMs);
    assert.ok(fake.landings[i].at >= fake.cues[i].at + fake.cues[i].leadMs);
  }
});

test("interrupt during a relay lands only the in-flight Pekora and stops the chain", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4), step(6, 7)] });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: T.manualPopMs, prev: { r: 0, c: 0 } }, 0);
  assert.equal(seq.isAutoPlacing, true);
  // Advance until the first step is cued / in flight, before it lands.
  for (let t = 0; t <= 400; t += 16) {
    fake.setNow(t);
    seq.tick(t);
  }
  assert.equal(fake.landings.length, 0);
  assert.ok(fake.log.includes("cue 1 1,1 from 0,0"));
  seq.interrupt();
  // Only the in-flight step lands (plus its Auto x waves); steps 2 and 3 do not run.
  assert.deepEqual(fake.landings.map(l => [l.r, l.c, l.animate]), [[1, 1, false]]);
  assert.deepEqual(fake.log, ["waves 0,0", "cue 1 1,1 from 0,0", "waves 1,1"]);
  assert.deepEqual(fake.finishes, [{ placed: 1, cleared: false, animated: false }]);
  assert.equal(seq.active, false);
  assert.equal(seq.isAutoPlacing, false);
});

test("interrupt after a landing finishes its wave without starting the next step", () => {
  const fake = fakeHost({ steps: [step(1, 1), step(3, 4), step(6, 7)] });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: T.manualPopMs, prev: { r: 0, c: 0 } }, 0);
  for (let t = 0; t <= 700 && fake.landings.length < 1; t += 16) {
    fake.setNow(t);
    seq.tick(t);
  }
  assert.equal(fake.landings.length, 1);
  seq.interrupt();
  assert.equal(fake.landings.length, 1);
  assert.deepEqual(fake.finishes, [{ placed: 1, cleared: false, animated: false }]);
  assert.equal(seq.active, false);
});

test("interrupt during the ninth Pekora relay lands it and clears without Auto x", () => {
  const fake = fakeHost({ steps: [step(1, 1)], clearAfter: 1 });
  const seq = new AutoAssistSequencer(fake.host);
  seq.start({ chain: true, holdMs: 0 }, 0);
  fake.setNow(0);
  seq.tick(0);
  assert.equal(fake.landings.length, 0);
  seq.interrupt();
  assert.deepEqual(fake.landings.map(l => [l.r, l.c, l.animate]), [[1, 1, false]]);
  assert.deepEqual(fake.log, ["cue 1 1,1 from -"]);
  assert.deepEqual(fake.finishes, [{ placed: 1, cleared: true, animated: false }]);
});

test("plain Auto x without Auto Pekora is not marked as isAutoPlacing", () => {
  const fake = fakeHost({ steps: [step(1, 1)], autoExclude: true, autoPlace: false });
  const seq = new AutoAssistSequencer(fake.host);
  assert.equal(seq.start({ waveFrom: { r: 0, c: 0 }, chain: true, holdMs: T.manualPopMs, prev: { r: 0, c: 0 } }, 0), true);
  assert.equal(seq.active, true);
  assert.equal(seq.isAutoPlacing, false);
});
