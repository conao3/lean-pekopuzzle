import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  SIZE,
  solveBoard,
  actionToCanonicalJson,
  generateVerifiedPuzzle,
  findUpToTwoSolutions,
} from "./engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const leanBin = path.join(repoRoot, ".lake", "build", "bin", "pekopuzzle-verify");

const DIFFS = ["easy", "normal", "hard"];
const PER_DIFF = 40;
const cases = [];

const tGen0 = Date.now();
for (const diff of DIFFS) {
  for (let i = 0; i < PER_DIFF; i++) {
    const p = generateVerifiedPuzzle(diff);
    const sols = findUpToTwoSolutions(p.regionGrid);
    if (sols.length !== 1) {
      throw new Error(`Generator emitted non-unique board (${sols.length} solutions) for ${diff}`);
    }
    cases.push({ diff, maxLevel: diff === "easy" ? 2 : diff === "normal" ? 3 : 4, puzzle: p });
  }
}
const genMs = Date.now() - tGen0;

// Serialize all boards to the Lean verified solver CLI
const inputLines = cases.map(({ maxLevel, puzzle }) => {
  const flat = puzzle.regionGrid.flat().join(" ");
  return `${SIZE} ${maxLevel} ${flat}`;
});

const tLean0 = Date.now();
const proc = spawnSync(leanBin, [], {
  input: inputLines.join("\n") + "\n",
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const leanMs = Date.now() - tLean0;

if (proc.status !== 0) {
  console.error("Lean verifier failed:", proc.stderr);
  process.exit(1);
}

const leanLines = proc.stdout.trim().split("\n").map((l) => JSON.parse(l));
if (leanLines.length !== cases.length) {
  throw new Error(`Expected ${cases.length} results from Lean, got ${leanLines.length}`);
}

let exactTraceMatches = 0;
const levelDist = { easy: {}, normal: {}, hard: {} };

for (let i = 0; i < cases.length; i++) {
  const { diff, maxLevel, puzzle } = cases[i];
  const jsRes = solveBoard(puzzle.regionGrid, maxLevel);
  const leanRes = leanLines[i];

  if (!leanRes.solved || !jsRes.solved) {
    throw new Error(`Case ${i} (${diff}) failed to solve: lean=${leanRes.solved}, js=${jsRes.solved}`);
  }
  if (JSON.stringify(leanRes.solution) !== JSON.stringify(jsRes.solution)) {
    throw new Error(
      `Case ${i} solution mismatch: lean=${JSON.stringify(leanRes.solution)} js=${JSON.stringify(jsRes.solution)}`
    );
  }
  if (leanRes.maxLevelUsed !== jsRes.maxLevelUsed) {
    throw new Error(
      `Case ${i} maxLevelUsed mismatch: lean=${leanRes.maxLevelUsed} js=${jsRes.maxLevelUsed}`
    );
  }
  const jsTrace = jsRes.trace.map(actionToCanonicalJson);
  if (JSON.stringify(leanRes.trace) !== JSON.stringify(jsTrace)) {
    // Report first differing step for easy debugging
    const len = Math.max(leanRes.trace.length, jsTrace.length);
    for (let s = 0; s < len; s++) {
      if (JSON.stringify(leanRes.trace[s]) !== JSON.stringify(jsTrace[s])) {
        throw new Error(
          `Case ${i} trace mismatch at step ${s}:\n  lean=${JSON.stringify(leanRes.trace[s])}\n  js  =${JSON.stringify(jsTrace[s])}`
        );
      }
    }
  }
  exactTraceMatches++;
  const k = `Lv${leanRes.maxLevelUsed}`;
  levelDist[diff][k] = (levelDist[diff][k] || 0) + 1;
}

console.log(
  JSON.stringify(
    {
      totalCases: cases.length,
      exactTraceMatches,
      uniqueSolutions: cases.length,
      zeroLuckRate: "100%",
      genMs,
      avgGenMs: Number((genMs / cases.length).toFixed(2)),
      leanVerifyMs: leanMs,
      levelDist,
    },
    null,
    2
  )
);
