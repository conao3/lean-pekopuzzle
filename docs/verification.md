# pekopuzzle Verification, CLI & Architecture Reference

## Formal Verification in Lean 4

The six rules in `leankeel.toml` reject proof holes, custom and nonstandard axioms, unsafe declarations, external declarations and `implementedBy` overrides.

The deduction and uniqueness theorems apply to arbitrary board sizes and region partitions. A separate 4x4 counterexample demonstrates why a cell must be distinct from its neighbors. `Audit.lean` verifies that all 17 audited theorems depend only on subsets of the standard Lean axioms `[propext, Classical.choice, Quot.sound]` (seven theorems use only `[propext, Quot.sound]`), with neither `sorryAx` nor `Lean.ofReduceBool`.

| Theorem | File | Statement |
|---|---|---|
| `step_sound` | `Pekopuzzle/Soundness.lean` | Any single Level 1 (forced cell / interference), Level 2 (group confinement), Level 3 (common 8-neighbor / common conflict), Level 4 (arbitrary-$k$ Hall), or Level 5 (Mixed Hall with 2x2 boxes) step preserves compatibility with every valid solution. |
| `steps_sound` | `Pekopuzzle/Soundness.lean` | Any finite sequence of sound deduction steps preserves compatibility. |
| `deduction_forces_unique` | `Pekopuzzle/Soundness.lean` | A sound deduction sequence that fixes a complete placement rules out all other valid solutions. |
| `solved_implies_unique` | `Pekopuzzle/Soundness.lean` | If sound deductions from the initial board determine a valid solution `cand`, then `cand` is the **unique** solution. |
| `deduction_contradiction_unsat` | `Pekopuzzle/Soundness.lean` | If sound deductions eliminate every cell in a group, no valid solution exists. |
| `buggy_common_neighbor_unsound` | `Pekopuzzle/Soundness.lean` | Constructive 4x4 counterexample proving that omitting `q ≠ p` (`isAdjacentBuggy`) in Level 3 destroys soundness. |
| `checkActionB_sound` | `Pekopuzzle/Solver.lean` | Passing the executable Boolean checker `checkActionB` implies the propositional `Step` relation. |
| `solveBoard_unique` | `Pekopuzzle/Solver.lean` | If the `Array CellMark` solver `solveBoard` returns `some cand`, then `HasUniqueSolution b cand` holds. |
| `solveFlat_unique` | `Pekopuzzle/Api.lean` | For `0 < n`, if the `leanfran`-exported `solveFlat n maxLevel flatRegions` returns `solved = true` (which requires `n * n` region IDs all strictly below `n`), then `boardOfFlat n hpos flatRegions` has a unique valid solution. |
| `findHintAction_sound` | `Pekopuzzle/Api.lean` | Every hint returned by `findHintAction` is a valid single-step deduction from the current visible board state. |
| `findHintBatch_sound` | `Pekopuzzle/Api.lean` | Every target cell in a batched hint returned by `findHintBatch` is justified by a sound single-step deduction on the visible board state. |
| `explainExclude_sound` | `Pekopuzzle/Api.lean` | Every deduction action returned by `explainExclude` to justify a player's `×` mark is a provably sound `Step` excluding that cell. |
| `classifyExclude_sound` | `Pekopuzzle/Api.lean` | Whenever `classifyExclude` assigns a positive logic level (Lv1 through Lv5) to a player's `×` mark, that elimination is a sound `Step`. |
| `basicConflictClosure_compatible` | `Pekopuzzle/Api.lean` | Treating every unknown cell that conflicts with a placed Pekora as `×` (the virtual Level 1 closure) keeps compatibility with every valid solution. |
| `findBasicAutoPlace_sound` | `Pekopuzzle/Api.lean` | Every Pekora that Auto Pekora places via `findBasicAutoPlace` is on an unknown cell, is a Level 1 forced-cell step on the virtual closure, and agrees with every valid solution compatible with the visible board. |
| `explainMark_sound` | `Pekopuzzle/Api.lean` | Every sequence returned by `explainMark` to justify a player's mark is a chain of sound `Step`s from the visible board that ends with exactly that mark. |
| `isValidSolutionFlat_sound` | `Pekopuzzle/Api.lean` | If `isValidSolutionFlat` accepts a flat board and column list, the columns form a valid solution of the board. |

## Puzzle Verification & Mutation Audit

The generator grows connected regions around a solution and searches for alternative solutions to guide local repairs. For the two hardest tiers, Lean screens candidate boards using conflict masks and the Hall rule finders. Shared links must contain nine edge-connected regions; a shared board that Lean cannot verify within 10 seconds is rejected, and the worker restarts for the next request.

Both generated boards and shared links must pass `solveFlat`, which requires `0 < n` and `n * n` region IDs all strictly below `n`. Under `0 < n`, `solveFlat_unique` guarantees uniqueness on `boardOfFlat n hpos flatRegions` for every accepted board. The highest deduction level in the solver trace determines the difficulty.

`web/verify.ts` differential-tests all 15 fixed reserve puzzles, 25 freshly generated puzzles (5 per tier), and 5 negative cases against the native Lean binary (`pekopuzzle-verify`), plus an independent brute-force solution counter (`findUpToTwoSolutions`).

`audit/` is a separate Lake package that uses [leanassay](https://github.com/conao3/lean-leanassay) to check that the theorem statements pin down the executable code (`make assay`). It covers adjacency, group, slot, conflict, distinctness, solution checks, and flat state writes.

## Trusted Computing Base

- **Lean 4 kernel and standard axioms**: Subsets of `[propext, Classical.choice, Quot.sound]` (pinned in `audit.expected`).
- **Lean native C backend and `VerifyCli.lean`**: Compiles `pekopuzzle-verify`, used as the reference executable in differential testing (`web/verify.ts`).
- **`leanfran` transpiler and runtime (`leanfran@0.23.0`)**: Trusted for IR-to-TypeScript translation and runtime execution, checked for freshness by `make check-generate` and cross-checked in `web/verify.ts`.
- **`leankeel` static source verifier**: Enforces the six deny rules in `leankeel.toml` across `Pekopuzzle.lean`, `Pekopuzzle/`, `VerifyCli.lean`, and `Audit.lean`.
- **Handwritten TypeScript glue and browser JS engine**: `web/src/generator.ts`, `web/src/shareCode.ts`, worker coordination, and UI interpretation of `solved`. `web/public/_headers` sets a strict `Content-Security-Policy`.

## Native Verification CLI & Browser Checks

Build `VerifyCli.lean` and pass one puzzle per line on stdin as `<size> <maxLevel> <n*n space-separated region IDs (row-major, 0..n-1)>` (`--help` prints usage; invalid tokens or out-of-range IDs emit error JSON and exit with status `1`):

```bash
nix develop -c lake build pekopuzzle-verify
printf '4 2 2 0 1 1 2 3 1 1 2 3 3 3 2 3 3 3\n' | .lake/build/bin/pekopuzzle-verify
```

Each line outputs JSON with `solved`, `maxLevelUsed`, `steps`, `solution` (column index per row, or `null`), and the deduction `trace`.

Run `make e2e` to test the production bundle in Chromium/Chrome (override with `CHROMIUM_PATH`):

```bash
CHROMIUM_PATH=/path/to/chromium nix develop -c make e2e
```

## Web Demo Controls & Details

- **Touch and mouse**: Tap to toggle `×` or drag across cells. Double-tap (within 300 ms) or right-click to place or remove a piece.
- **Auto assist**: Independent toggles for Auto `×` and Auto Pekora (Lv1 forced placements via `findBasicAutoPlaceFlat`, never contradicting the solution).
- **Keyboard and history**: Arrow keys, Home/End, Space (`×`), Enter (piece), Z (undo), Y / Shift+Z (redo), up to 500 changes.
- **Hints (H) and Last move (E)**: Prioritizes mistaken crosses, then Lv1 rules, then Lv2+ rules within the saved level limit.
- **Scoring & local records**: Placements earn points for their explanation level; manual crosses earn points for direct deductions; clearing awards 10 points per remaining eligible cell. Star button exports/imports JSON backups and preserves `pekopuzzle_progress_v1.original`.
- **Sharing & difficulty**: 44-character Base64url board codes (`?b=...`); five tiers (`peko` Lv1, `easy` Lv2, `normal` Lv3, `hard` Lv4 Hall, `pekora` Lv5 Mixed Hall); English/Japanese coordinates, pastel or Color Universal Design palette, and optional geometric patterns.

## Repository Structure

- `Pekopuzzle/Model.lean`: Board representation, valid solutions, strict 8-adjacency (`isAdjacent`), buggy adjacency (`isAdjacentBuggy`), groups, and capacity-1 slots (`Slot` including 2x2 boxes)
- `Pekopuzzle/State.lean`: Deduction board state (`CellMark`, `BoardState`) and solution compatibility (`Compatible`)
- `Pekopuzzle/Rules.lean`: Level 1 through Level 5 deduction rules (`Step`) and buggy Level 3 rule (`BuggyCommonNeighborStep`)
- `Pekopuzzle/Soundness.lean`: Soundness theorems, Pigeonhole/Hall/Mixed-Hall elimination proofs, uniqueness corollaries, and the 4x4 counterexample
- `Pekopuzzle/Solver.lean`: `Array CellMark` executable solver with verified action checker (`solveBoard`, `solveBoard_unique`)
- `Pekopuzzle/Api.lean`: Flat array API exported via `leanfran` (`solveFlat`, `mayRequireHallFlat`, `findHintFlat`, `findHintBatchFlat`, `explainMoveFlat`, `classifyMoveFlat`, `findBasicAutoPlaceFlat`, `isValidSolutionFlat`)
- `leanfran.toml`: Code generation config (`Pekopuzzle.Api` -> `web/src/_lean/Pekopuzzle/Api.ts`)
- `VerifyCli.lean`: Native Lean verification CLI (`pekopuzzle-verify`)
- `Audit.lean` / `audit.expected`: Automated axiom audit
- `audit/`: Mutation audit of the executable checkers (separate Lake package)
- `flake.nix`: Development shell, `pekopuzzle-verify` and `web` packages, and checks
- `web/`: Vite + TypeScript web application (`src/`, `public/`, `e2e/`, `cloudflare.config.ts`, `verify.ts`)
