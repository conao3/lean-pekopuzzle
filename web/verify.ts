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
} from "./src/generator.ts";
import { encodeBoardCode } from "./src/shareCode.ts";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const leanBin = path.join(repoRoot, ".lake", "build", "bin", "pekopuzzle-verify");

const DIFFS: readonly Difficulty[] = ["peko", "easy", "normal", "hard", "pekora"];
const PER_DIFF = 5;
const cases: { diff: Difficulty; maxLevel: number; puzzle: ReturnType<typeof generateVerifiedPuzzle> }[] = [];

const tGen0 = Date.now();
for (const diff of DIFFS) {
  const { minLevel, maxLevel } = DIFFICULTY_CONFIG[diff];
  for (let i = 0; i < PER_DIFF; i++) {
    const p = generateVerifiedPuzzle(diff);
    if (p.maxLevelUsed < minLevel || p.maxLevelUsed > maxLevel) {
      throw new Error(`Expected Lv${minLevel}-${maxLevel} for ${diff}, got Lv${p.maxLevelUsed}`);
    }
    const sols = findUpToTwoSolutions(p.regionGrid);
    if (sols.length !== 1) {
      throw new Error(`Generator emitted non-unique board (${sols.length} solutions) for ${diff}`);
    }
    if (!Pekopuzzle.isValidSolutionFlat(SIZE, p.flatRegions, p.solutionCols)) {
      throw new Error(`leanfran isValidSolutionFlat rejected generated solution for ${diff}`);
    }
    if (i === 0) {
      const code = encodeBoardCode(p.flatRegions);
      const decoded = loadSharedPuzzle(code);
      if (
        !decoded ||
        code.length !== 44 ||
        decoded.maxLevelUsed !== p.maxLevelUsed ||
        JSON.stringify(decoded.solutionCols) !== JSON.stringify(p.solutionCols)
      ) {
        throw new Error(`Share code round-trip mismatch for ${diff}`);
      }
    }
    cases.push({ diff, maxLevel, puzzle: p });
  }
}
if (loadSharedPuzzle("invalid-code") !== null || loadSharedPuzzle("A".repeat(44)) !== null) {
  throw new Error("loadSharedPuzzle accepted invalid board code");
}
const genMs = Date.now() - tGen0;

// Cross-check the leanfran-compiled TypeScript output against Lean's native C backend CLI
const inputLines = cases.map(({ maxLevel, puzzle }) => `${SIZE} ${maxLevel} ${puzzle.flatRegions.join(" ")}`);
const tLean0 = Date.now();
const proc = spawnSync(leanBin, [], {
  input: inputLines.join("\n") + "\n",
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const leanMs = Date.now() - tLean0;
if (proc.status !== 0) {
  console.error("Lean native verifier failed:", proc.stderr);
  process.exit(1);
}

const leanLines = proc.stdout.trim().split("\n").map((l) => JSON.parse(l));
if (leanLines.length !== cases.length) {
  throw new Error(`Expected ${cases.length} results from Lean, got ${leanLines.length}`);
}

const levelDist: Record<Difficulty, Record<string, number>> = {
  easy: {},
  normal: {},
  hard: {},
  pekora: {},
};
let nativeMatches = 0;

for (let i = 0; i < cases.length; i++) {
  const { diff, puzzle } = cases[i];
  const nativeRes = leanLines[i];
  if (!nativeRes.solved) {
    throw new Error(`Case ${i} (${diff}) solved by leanfran TS but not Lean native`);
  }
  if (JSON.stringify(nativeRes.solution) !== JSON.stringify(puzzle.solutionCols)) {
    throw new Error(`Case ${i} solution mismatch between leanfran TS and Lean native`);
  }
  if (nativeRes.maxLevelUsed !== puzzle.maxLevelUsed) {
    throw new Error(`Case ${i} maxLevelUsed mismatch: native=${nativeRes.maxLevelUsed} ts=${puzzle.maxLevelUsed}`);
  }
  if (nativeRes.steps !== puzzle.trace.length) {
    throw new Error(`Case ${i} step count mismatch: native=${nativeRes.steps} ts=${puzzle.trace.length}`);
  }
  nativeMatches++;
  const k = `Lv${puzzle.maxLevelUsed}`;
  levelDist[diff][k] = (levelDist[diff][k] || 0) + 1;
}

console.log(
  JSON.stringify(
    {
      totalCases: cases.length,
      leanfranToNativeMatches: nativeMatches,
      uniqueSolutions: cases.length,
      zeroLuckRate: "100%",
      genAndLeanfranSolveMs: genMs,
      avgMsPerBoard: Number((genMs / cases.length).toFixed(2)),
      leanNativeVerifyMs: leanMs,
      levelDist,
    },
    null,
    2,
  ),
);
