import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  SIZE,
  DIFFICULTY_CONFIG,
  generateVerifiedPuzzle,
  loadSharedPuzzle,
  findUpToTwoSolutions,
  type Difficulty,
  type VerifiedPuzzle,
} from "./src/generator.ts";
import { RESERVE } from "./src/puzzlePool.ts";
import { encodeBoardCode } from "./src/shareCode.ts";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const leanBin = path.join(repoRoot, ".lake", "build", "bin", "pekopuzzle-verify");

const DIFFS: readonly Difficulty[] = ["peko", "easy", "normal", "hard", "pekora"];
const PER_DIFF = 5;

interface PositiveCase {
  label: string;
  diff: Difficulty;
  maxLevel: number;
  code: string;
  puzzle: VerifiedPuzzle;
}

interface NegativeCase {
  label: string;
  maxLevel: number;
  flatRegions: number[];
  code: string;
}

interface NativeActionJson {
  level: number;
  rule: string;
  target: number[];
  group?: string;
  from?: number[];
  g1?: string;
  g2?: string;
  gs1?: string[];
  gs2?: string[];
  ss2?: string[];
  h0?: string;
  s0?: string;
}

interface NativeResultJson {
  solved?: boolean;
  maxLevelUsed?: number;
  steps?: number;
  solution?: number[] | null;
  trace?: NativeActionJson[];
  error?: string;
}

function safeBoardCode(flatRegions: readonly number[]): string {
  if (
    flatRegions.length === SIZE * SIZE &&
    flatRegions.every((v) => Number.isInteger(v) && v >= 0 && v < SIZE)
  ) {
    return encodeBoardCode(flatRegions);
  }
  return `raw:[${flatRegions.join(",")}]`;
}

for (const help of ["--help", "-h"]) {
  for (const args of [[help, "--bad"], ["--bad", help]]) {
    const result = spawnSync(leanBin, args, { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unknown arguments/);
    assert.equal(result.stdout, "");
  }
}

function runNativeVerifier(inputLines: readonly string[], allowErrorExit = false) {
  const proc = spawnSync(leanBin, [], {
    input: inputLines.join("\n") + "\n",
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (proc.error) {
    const err = proc.error as { code?: string; message?: string };
    const hint =
      err.code === "ENOENT"
        ? ` Binary not found at ${leanBin}; run 'lake build pekopuzzle-verify' first.`
        : "";
    throw new Error(
      `Failed to execute Lean native verifier (${err.message ?? String(proc.error)}).${hint}`,
    );
  }
  if (proc.signal) {
    const stderr = proc.stderr ? `: ${proc.stderr.trim()}` : "";
    throw new Error(`Lean native verifier terminated by signal ${proc.signal}${stderr}`);
  }
  if (!allowErrorExit && proc.status !== 0) {
    const stderr = proc.stderr ? `: ${proc.stderr.trim()}` : "";
    const stdout = proc.stdout ? ` (stdout: ${proc.stdout.trim().slice(0, 200)})` : "";
    throw new Error(`Lean native verifier exited with code ${proc.status}${stderr}${stdout}`);
  }
  return proc;
}

const cases: PositiveCase[] = [];
let reserveCaseCount = 0;
let generatedCaseCount = 0;
let uniqueSolutions = 0;

const tGen0 = Date.now();

// 1. Fixed regression corpus: all 15 reserve boards (3 per difficulty)
for (const diff of DIFFS) {
  const { minLevel, maxLevel } = DIFFICULTY_CONFIG[diff];
  for (const [idx, code] of RESERVE[diff].entries()) {
    const p = loadSharedPuzzle(code);
    if (!p) {
      throw new Error(`Reserve puzzle ${diff}#${idx} (board=${code}) failed loadSharedPuzzle`);
    }
    if (p.difficulty !== diff || p.maxLevelUsed < minLevel || p.maxLevelUsed > maxLevel) {
      throw new Error(
        `Reserve puzzle ${diff}#${idx} (board=${code}) expected Lv${minLevel}-${maxLevel} (${diff}), got Lv${p.maxLevelUsed} (${p.difficulty})`,
      );
    }
    const sols = findUpToTwoSolutions(p.regionGrid);
    if (sols.length !== 1) {
      throw new Error(
        `Reserve puzzle ${diff}#${idx} (board=${code}) has ${sols.length} solutions instead of 1`,
      );
    }
    uniqueSolutions++;
    if (!Pekopuzzle.isValidSolutionFlat(SIZE, p.flatRegions, p.solutionCols)) {
      throw new Error(
        `leanfran isValidSolutionFlat rejected reserve solution for ${diff}#${idx} (board=${code})`,
      );
    }
    cases.push({ label: `reserve:${diff}#${idx}`, diff, maxLevel, code, puzzle: p });
    reserveCaseCount++;
  }
}

// 2. Dynamic generated corpus: 5 fresh puzzles per difficulty
for (const diff of DIFFS) {
  const { minLevel, maxLevel } = DIFFICULTY_CONFIG[diff];
  for (let i = 0; i < PER_DIFF; i++) {
    const p = generateVerifiedPuzzle(diff);
    const code = safeBoardCode(p.flatRegions);
    if (p.maxLevelUsed < minLevel || p.maxLevelUsed > maxLevel) {
      throw new Error(
        `Expected Lv${minLevel}-${maxLevel} for ${diff}#${i} (board=${code}), got Lv${p.maxLevelUsed}`,
      );
    }
    const sols = findUpToTwoSolutions(p.regionGrid);
    if (sols.length !== 1) {
      throw new Error(
        `Generator emitted non-unique board (${sols.length} solutions) for ${diff}#${i} (board=${code})`,
      );
    }
    uniqueSolutions++;
    if (!Pekopuzzle.isValidSolutionFlat(SIZE, p.flatRegions, p.solutionCols)) {
      throw new Error(
        `leanfran isValidSolutionFlat rejected generated solution for ${diff}#${i} (board=${code})`,
      );
    }
    if (i === 0) {
      const decoded = loadSharedPuzzle(code);
      if (
        !decoded ||
        code.length !== 44 ||
        decoded.maxLevelUsed !== p.maxLevelUsed ||
        JSON.stringify(decoded.solutionCols) !== JSON.stringify(p.solutionCols)
      ) {
        throw new Error(`Share code round-trip mismatch for ${diff}#${i} (board=${code})`);
      }
    }
    cases.push({ label: `generated:${diff}#${i}`, diff, maxLevel, code, puzzle: p });
    generatedCaseCount++;
  }
}

if (loadSharedPuzzle("invalid-code") !== null || loadSharedPuzzle("A".repeat(44)) !== null) {
  throw new Error("loadSharedPuzzle accepted invalid board code");
}

// 3. Deterministic negative cases (unsolvable, multi-solution, maxLevel-restricted)
const noSolutionRegions = Array.from({ length: SIZE * SIZE }, (_, idx) => {
  if (idx === 0) return 0;
  if (idx === 1) return 1;
  const r = Math.floor(idx / SIZE);
  return Math.min(SIZE - 1, Math.max(2, r + 1));
});
const multiSolutionRegions = Array.from({ length: SIZE * SIZE }, (_, idx) =>
  Math.floor(idx / SIZE),
);
const hardReserve = loadSharedPuzzle(RESERVE.hard[0]);
const pekoraReserve = loadSharedPuzzle(RESERVE.pekora[0]);
if (!hardReserve || !pekoraReserve) {
  throw new Error("Failed to load reserve boards for maxLevel-restricted negative checks");
}

const validNegativeCases: NegativeCase[] = [
  {
    label: "negative:no-solution",
    maxLevel: 5,
    flatRegions: noSolutionRegions,
    code: safeBoardCode(noSolutionRegions),
  },
  {
    label: "negative:multiple-solutions",
    maxLevel: 5,
    flatRegions: multiSolutionRegions,
    code: safeBoardCode(multiSolutionRegions),
  },
  {
    label: "negative:maxLevel-restricted-hard",
    maxLevel: 2,
    flatRegions: hardReserve.flatRegions,
    code: RESERVE.hard[0],
  },
  {
    label: "negative:maxLevel-restricted-pekora",
    maxLevel: 4,
    flatRegions: pekoraReserve.flatRegions,
    code: RESERVE.pekora[0],
  },
];

const genMs = Date.now() - tGen0;

// Cross-check the leanfran-compiled TypeScript output against Lean's native C backend CLI
const inputLines = [
  ...cases.map(({ maxLevel, puzzle }) => `${SIZE} ${maxLevel} ${puzzle.flatRegions.join(" ")}`),
  ...validNegativeCases.map(
    ({ maxLevel, flatRegions }) => `${SIZE} ${maxLevel} ${flatRegions.join(" ")}`,
  ),
];
const tLean0 = Date.now();
const proc = runNativeVerifier(inputLines);

// Also cross-check out-of-range region ID rejection on both leanfran TS and Lean native CLI
const outOfRangeRegions = [...hardReserve.flatRegions];
outOfRangeRegions[0] = SIZE;
const outOfRangeTs = Pekopuzzle.solveFlat(SIZE, 5, outOfRangeRegions);
if (
  outOfRangeTs.solved ||
  outOfRangeTs.solution.length !== 0 ||
  Pekopuzzle.isValidSolutionFlat(SIZE, outOfRangeRegions, hardReserve.solutionCols)
) {
  throw new Error(
    `leanfran TS failed to reject out-of-range region ID (${safeBoardCode(outOfRangeRegions)})`,
  );
}
const outOfRangeProc = runNativeVerifier([`${SIZE} 5 ${outOfRangeRegions.join(" ")}`], true);
const leanMs = Date.now() - tLean0;

const outOfRangeNative = JSON.parse(outOfRangeProc.stdout.trim()) as NativeResultJson;
if (
  outOfRangeProc.status !== 1 ||
  outOfRangeNative.error !== "invalid region id" ||
  outOfRangeNative.solved
) {
  throw new Error(
    `Lean native verifier did not reject out-of-range region ID as expected: status=${outOfRangeProc.status}, body=${outOfRangeProc.stdout.trim()}`,
  );
}

const expectedLineCount = cases.length + validNegativeCases.length;
const leanLines = proc.stdout
  .trim()
  .split("\n")
  .filter((l) => l.length > 0)
  .map((l) => JSON.parse(l) as NativeResultJson);
if (leanLines.length !== expectedLineCount) {
  throw new Error(`Expected ${expectedLineCount} results from Lean, got ${leanLines.length}`);
}

const levelDist: Record<string, Record<string, number>> = Object.fromEntries(
  DIFFS.map((diff) => [diff, {}]),
);
type BrowserAction = PositiveCase["puzzle"]["trace"][number];
type BrowserGroup = BrowserAction["groups1"][number];

function groupCode(group: BrowserGroup): string {
  switch (group.kind) {
    case "row":
      return "R" + group.idx;
    case "col":
      return "C" + group.idx;
    case "region":
      return "G" + group.idx;
    case "box2":
      return "B" + group.idx + "_" + group.idx2;
  }
}

function comparableAction(action: BrowserAction) {
  const target = [Number(action.targetRow), Number(action.targetCol)];
  const level = Number(action.level);
  const groups1 = action.groups1.map(groupCode);
  const groups2 = action.groups2.map(groupCode);
  switch (action.rule) {
    case "placeSingle":
      return { level, target, rule: action.rule, group: groups1[0] };
    case "excludeConflict":
      return {
        level,
        target,
        rule: action.rule,
        from: [Number(action.fromRow), Number(action.fromCol)],
      };
    case "groupContainment":
      return { level, target, rule: action.rule, g1: groups1[0], g2: groups2[0] };
    case "commonNeighbor":
      return { level, target, rule: action.rule, group: groups1[0] };
    case "subsetExclusion":
      return { level, target, rule: action.rule, gs1: groups1, gs2: groups2 };
    case "mixedHall":
      return { level, target, rule: action.rule, gs1: groups1, ss2: groups2 };
    case "commonConflict":
      return { level, target, rule: action.rule, group: groups1[0] };
  }
}

let nativeMatches = 0;
let deductionSolved = 0;

for (let i = 0; i < cases.length; i++) {
  const { label, diff, code, puzzle } = cases[i];
  const nativeRes = leanLines[i];
  if (nativeRes.error) {
    throw new Error(
      `Case ${i} (${label}, board=${code}) rejected by Lean native verifier: ${nativeRes.error}`,
    );
  }
  if (!nativeRes.solved) {
    throw new Error(
      `Case ${i} (${label}, board=${code}) solved by leanfran TS but not Lean native`,
    );
  }
  if (JSON.stringify(nativeRes.solution) !== JSON.stringify(puzzle.solutionCols)) {
    throw new Error(
      `Case ${i} (${label}, board=${code}) solution mismatch between leanfran TS and Lean native`,
    );
  }
  if (nativeRes.maxLevelUsed !== puzzle.maxLevelUsed) {
    throw new Error(
      `Case ${i} (${label}, board=${code}) maxLevelUsed mismatch: native=${nativeRes.maxLevelUsed} ts=${puzzle.maxLevelUsed}`,
    );
  }
  if (nativeRes.steps !== puzzle.trace.length || !nativeRes.trace) {
    throw new Error(
      `Case ${i} (${label}, board=${code}) step count mismatch: native=${nativeRes.steps} ts=${puzzle.trace.length}`,
    );
  }
  for (const [step, action] of puzzle.trace.entries()) {
    // The Lean CLI exposes the chosen Hall slot separately; ApiAction omits it.
    const { h0: _hallGroup, s0: _mixedSlot, ...nativeAction } = nativeRes.trace[step];
    assert.deepEqual(
      comparableAction(action),
      nativeAction,
      `Case ${i} (${label}, board=${code}), deduction ${step}`,
    );
  }
  nativeMatches++;
  if (puzzle.trace.length > 0 && nativeRes.solved) {
    deductionSolved++;
  }
  const k = `Lv${puzzle.maxLevelUsed}`;
  levelDist[diff][k] = (levelDist[diff][k] || 0) + 1;
}

let negativeMatches = 1; // Includes out-of-range region ID rejection verified above
for (let j = 0; j < validNegativeCases.length; j++) {
  const neg = validNegativeCases[j];
  const nativeRes = leanLines[cases.length + j];
  if (nativeRes.error) {
    throw new Error(
      `Negative case ${j} (${neg.label}, board=${neg.code}) returned unexpected native error: ${nativeRes.error}`,
    );
  }
  const tsRes = Pekopuzzle.solveFlat(SIZE, neg.maxLevel, neg.flatRegions);
  if (tsRes.solved || nativeRes.solved) {
    throw new Error(
      `Negative case ${j} (${neg.label}, board=${neg.code}) unexpectedly solved: native=${nativeRes.solved} ts=${tsRes.solved}`,
    );
  }
  if (nativeRes.solution !== null || tsRes.solution.length !== 0) {
    throw new Error(
      `Negative case ${j} (${neg.label}, board=${neg.code}) returned non-empty solution on unsolved board`,
    );
  }
  if (nativeRes.maxLevelUsed !== Number(tsRes.maxLevelUsed)) {
    throw new Error(
      `Negative case ${j} (${neg.label}, board=${neg.code}) maxLevelUsed mismatch: native=${nativeRes.maxLevelUsed} ts=${tsRes.maxLevelUsed}`,
    );
  }
  if (nativeRes.steps !== tsRes.trace.length || !nativeRes.trace) {
    throw new Error(
      `Negative case ${j} (${neg.label}, board=${neg.code}) step count mismatch: native=${nativeRes.steps} ts=${tsRes.trace.length}`,
    );
  }
  for (const [step, action] of tsRes.trace.entries()) {
    const { h0: _hallGroup, s0: _mixedSlot, ...nativeAction } = nativeRes.trace[step];
    assert.deepEqual(
      comparableAction(action),
      nativeAction,
      `Negative case ${j} (${neg.label}, board=${neg.code}), deduction ${step}`,
    );
  }
  negativeMatches++;
}

const totalNegativeCases = validNegativeCases.length + 1;
const ratePct = cases.length === 0 ? 0 : (deductionSolved / cases.length) * 100;
const zeroLuckRate = Number.isInteger(ratePct) ? `${ratePct}%` : `${ratePct.toFixed(1)}%`;

console.log(
  JSON.stringify(
    {
      totalCases: cases.length,
      reserveCases: reserveCaseCount,
      generatedCases: generatedCaseCount,
      leanfranToNativeMatches: nativeMatches,
      negativeCases: totalNegativeCases,
      negativeMatches,
      uniqueSolutions,
      zeroLuckRate,
      genAndLeanfranSolveMs: genMs,
      avgMsPerBoard: Number((genMs / cases.length).toFixed(2)),
      leanNativeVerifyMs: leanMs,
      levelDist,
    },
    null,
    2,
  ),
);
