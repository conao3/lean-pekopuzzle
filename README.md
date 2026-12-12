<p align="center">
  <img src="docs/assets/banner.png" alt="pekopuzzle: 1-Star Star Battle logic puzzles with Lean 4 soundness and uniqueness proofs" width="880">
</p>

<p align="center"><strong>1-Star Star Battle logic puzzles with Lean 4 soundness and uniqueness proofs</strong></p>

<p align="center">
  <a href="https://pekopuzzle.conao3.com"><img src="https://img.shields.io/badge/demo-pekopuzzle.conao3.com-3f8fe0" alt="Live Demo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/conao3/lean-pekopuzzle" alt="License: Apache-2.0"></a>
  <a href="lean-toolchain"><img src="https://img.shields.io/badge/Lean-v4.35.0-blue" alt="Lean v4.35.0"></a>
  <a href="https://github.com/conao3/lean-pekopuzzle/stargazers"><img src="https://img.shields.io/github/stars/conao3/lean-pekopuzzle?style=flat" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="#problem">Problem</a> |
  <a href="#quick-start">Quick Start</a> |
  <a href="#before--after">Before / After</a> |
  <a href="#web-demo">Web Demo</a> |
  <a href="#formal-verification-in-lean-4">Formal Verification</a> |
  <a href="#repository-structure">Structure</a> |
  <a href="#license">License</a>
</p>

# pekopuzzle

A Mathlib-free Lean 4 deduction engine for 1-Star Star Battle (LinkedIn Queens) puzzles that formally eliminates ambiguous guessing boards and unsound solver rules, compiled directly to browser TypeScript with [leanfran](https://github.com/conao3/lean-leanfran) and deployed as a 9x9 web puzzle at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com).

## Problem

Building a 1-Star Star Battle generator that never hands the player an ambiguous endgame or a trial-and-error board runs into two separate challenges:

1. **Generating playable unique-solution boards is hard**: Random colored partitions rarely have a unique solution, so skipping uniqueness checks leaves multiple valid placements and turns the endgame into a coin flip. Brute-force backtracking can test uniqueness, but it also accepts boards that require deep mental trial-and-error; ensuring a human-solvable board requires filtering with explicit human deduction rules.
2. **Hand-written deduction solvers are easy to get wrong**: Implementing those deduction rules manually invites subtle bugs. For example, omitting `q ≠ p` in the common-neighbor elimination rule (Level 3) makes a cell count as adjacent to itself, eliminating valid solution cells and falsely rejecting solvable boards.

By filtering boards with human deduction rules and formally proving those rules sound in Lean 4, `lean-pekopuzzle` eliminates ambiguous endgames, forced guessing, and solver bugs together.

## Quick Start

Verify all Lean 4 proofs, audit axioms against `audit.expected`, build the Vite production bundle, run the score and puzzle pool tests, and cross-check 25 generated puzzles (5 per difficulty) between the `leanfran`-generated TypeScript solver and the native Lean CLI:

```bash
nix develop -c make check
```

Run the web demo locally:

```bash
cd web && npm install && npm run dev
```

### Native Verification CLI (`VerifyCli.lean`)

`VerifyCli.lean` builds the native Lean executable `.lake/build/bin/pekopuzzle-verify`, which `web/verify.ts` uses to differential-test the `leanfran`-generated TypeScript solver against Lean's native C backend.

Build the binary and pass one puzzle per line on stdin as `<size> <maxLevel> <n*n space-separated region IDs (row-major, 0..n-1)>`:

```bash
lake build pekopuzzle-verify
printf '4 2 2 0 1 1 2 3 1 1 2 3 3 3 2 3 3 3\n' | .lake/build/bin/pekopuzzle-verify
```

Each line outputs a JSON object containing `solved`, `maxLevelUsed`, `steps`, `solution` (column index per row, or `null`), and the full deduction `trace` (abbreviated below):

```text
{"solved":true,"maxLevelUsed":1,"steps":16,"solution":[1,3,0,2],"trace":[{"level":1,"rule":"placeSingle","group":"G0","target":[0,1]}, ...]}
```

## Before / After

| Metric | Naive random generator + self-adjacency bug | `lean-pekopuzzle` (Lean 4 proofs + `leanfran` TS) |
|---|---|---|
| Unique solution rate | ~90% (unchecked fallback admits multiple solutions) | **100% (25 / 25, guaranteed by `solveFlat_unique`)** |
| Guess-free solvability | ~60% (false contradictions + bifurcation boards) | **100% (25 / 25, `hard` uses Lv4 Hall, `pekora` uses Lv5 Mixed Hall)** |
| Browser runtime code | Hand-written duplicate implementation | **Generated directly from Lean 4 via `leanfran`** |
| Rule soundness guarantee | None (self-adjacency silently rejects valid boards) | **Universal Lean 4 theorems `step_sound` and `solveFlat_unique`** |

## Web Demo

Live at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/?lang=en) (supports both English and Japanese via automatic browser detection, `?lang=en` / `?lang=ja`, or the in-game toggle). The screenshots below show generated sample boards using the default SVG theme.

### Initial Board (9x9 Shogi Coordinates, 9 Regions)

<img src="images/board-initial.png" width="600" alt="Initial 9x9 puzzle board" />

### Zero-Leap Logical Hints

<img src="images/board-playing-hint.png" width="600" alt="Zero-leap logical hint highlighted on the board" />

### Clear Cascade & Logic Points

<img src="images/board-cleared.png" width="600" alt="Puzzle cleared screen with score breakdown" />

### Key Features

- **Fast, tactile controls**: Single tap to mark `×`, drag across cells to paint or clear `×`, double-tap or right-click to place a piece, undo (`Z`), and a confirmation modal before discarding in-progress boards.
- **Keyboard controls**. Tab to the board, use the arrow keys to move, press Space to toggle `×`, and press Enter to place or remove a piece. Each cell announces its coordinates, region and mark.
- **Local scores and settings**. Open the star button to download a JSON copy of the saved records and current values. This file does not include the board in play. If a save warning appears, download the file before closing the tab. The game keeps the original score record under `pekopuzzle_progress_v1.original` before updating an existing save. Unreadable records stay untouched.
- **Permalink puzzle sharing**: Both the clear overlay and menu generate a 44-character Base64url link (`?b=...`) for the current board while keeping normal play URLs clean. Opening a shared link verifies the board directly in Lean (`solveFlat`) and selects the matching difficulty tier.
- **Localized coordinates, zero-leap hints, and last-move explanation**: Supports both English grid coordinates (`A` to `I`, `1` to `9`) and Japanese shogi file-and-rank coordinates on a 9x9 board, with a one-tap language switch in the footer and menu. Hint (`H`) first flags a mistaken cross. Otherwise it compares the supported Lv1 through Lv5 deductions on the visible board and chooses the single explanation that rules out the most unmarked cells. Ties favor the lower level. When no exclusion is available, it suggests a forced placement. Lean proves each target is justified (`findHintBatch_sound`). The reverse-inference button (`explainExclude_sound` / `explainMoveFlat`, shortcut `E`) explains why the player's most recent move is logically valid (single step or pruned multi-step lookahead chain).
- **Five strict difficulty levels with Web Worker prefetch**: Every generated board is guaranteed to require its target deduction tier (`peko`: Lv1 only, `easy`: Lv2, `normal`: Lv3, `hard`: Lv4 Hall elimination, `pekora`: Lv5 Mixed Hall with 2x2 boxes). A Web Worker prepares puzzles in the background. If generation takes longer than 2.5 seconds or the worker fails, the game verifies a reserve board of the requested difficulty using the shared puzzle loader. Each tier has three reserve boards. A separate worker handles scoring and explanations.
- **Real-time logic scoring and technique guide**: Every player move is classified by `classifyMoveFlat` (Lv1 through Lv5) to award points and update ranks. On clearing the 9th piece, any remaining unopened cells cascade open from top-left to bottom-right for `+10pt` each. An in-game guide illustrates Lv1 through Lv5 including Hall's Marriage Theorem and Mixed Hall with 2x2 boxes.
- **Accessible visuals**: Modern pastel 9-color default theme rendered with a single SVG border overlay (no CSS border corner notches), plus a Color Universal Design (CUD) 9-color palette optimized to `min ΔE00 >= 12` under Machado-2009 Protan, Deutan, and Tritan simulations alongside toggleable geometric region patterns.
- **Zero-cost static hosting**: Deployed to Cloudflare via `web/cloudflare.config.ts` in an assets-only configuration (`Total Upload: 0.00 KiB`), serving static files with zero Worker invocations.

## Formal Verification in Lean 4

All proofs are written in pure Lean 4 (`v4.35.0`) without Mathlib and hold universally for arbitrary board size `n : Nat` and arbitrary region partition `b : Board n`. `Audit.lean` verifies that all 13 audited theorems depend only on standard Lean axioms (`[propext, Classical.choice, Quot.sound]`), with neither `sorryAx` nor `Lean.ofReduceBool`.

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
| `solveFlat_unique` | `Pekopuzzle/Api.lean` | If the `leanfran`-exported `solveFlat` returns `solved = true`, the board has a unique solution. |
| `findHintAction_sound` | `Pekopuzzle/Api.lean` | Every hint returned by `findHintAction` is a valid single-step deduction from the current visible board state. |
| `findHintBatch_sound` | `Pekopuzzle/Api.lean` | Every target cell in a batched hint returned by `findHintBatch` is justified by a sound single-step deduction on the visible board state. |
| `explainExclude_sound` | `Pekopuzzle/Api.lean` | Every deduction action returned by `explainExclude` to justify a player's `×` mark is a provably sound `Step` excluding that cell. |
| `classifyExclude_sound` | `Pekopuzzle/Api.lean` | Whenever `classifyExclude` assigns a positive logic level (Lv1 through Lv5) to a player's `×` mark, that elimination is a sound `Step`. |

### Trusted Computing Base

- **Lean 4 kernel and standard axioms**: `[propext, Classical.choice, Quot.sound]` (pinned in `audit.expected`).
- **`leanfran` transpiler and runtime (`leanfran@0.17.0`)**: Trusted for IR-to-TypeScript translation, cross-checked across 25 puzzles (5 per difficulty) against the native Lean binary (`pekopuzzle-verify`) in `web/verify.ts`.
- **Board generation heuristics**: Region growth and local repair in `web/src/generator.ts` only propose candidates; uniqueness and guess-free solvability are enforced by the Lean-generated `Pekopuzzle.solveFlat`.

## Repository Structure

- `Pekopuzzle/Model.lean`: Board representation, valid solutions, strict 8-adjacency (`isAdjacent`), buggy adjacency (`isAdjacentBuggy`), groups, and capacity-1 slots (`Slot` including 2x2 boxes)
- `Pekopuzzle/State.lean`: Deduction board state (`CellMark`, `BoardState`) and solution compatibility (`Compatible`)
- `Pekopuzzle/Rules.lean`: Level 1 through Level 5 deduction rules (`Step`) and buggy Level 3 rule (`BuggyCommonNeighborStep`)
- `Pekopuzzle/Soundness.lean`: Soundness theorems, Pigeonhole/Hall/Mixed-Hall elimination proofs, uniqueness corollaries, and the 4x4 counterexample
- `Pekopuzzle/Solver.lean`: `Array CellMark` executable solver with verified action checker (`solveBoard`, `solveBoard_unique`)
- `Pekopuzzle/Api.lean`: Flat array API exported via `leanfran` (`solveFlat`, `findHintFlat`, `findHintBatchFlat`, `explainMoveFlat`, `classifyMoveFlat`, `isValidSolutionFlat`)
- `leanfran.toml`: Code generation config (`Pekopuzzle.Api` -> `web/src/_lean/Pekopuzzle/Api.ts`)
- `VerifyCli.lean`: Native Lean verification CLI (`pekopuzzle-verify`)
- `Audit.lean` / `audit.expected`: Automated axiom audit
- `web/`: Vite + TypeScript web application (`src/`, `public/`, `cloudflare.config.ts`, `verify.ts`)

## Name

`lean-pekopuzzle` combines `lean-` (the Lean 4 formal verification engine) with `pekopuzzle` (the Pekora-themed logic puzzle web demo).

## Derivative Work Notice & Guidelines

The web demo in this repository is an unofficial, free, ad-free fan-made puzzle created in accordance with Cover Corp.'s [hololive production Derivative Works Guidelines](https://hololivepro.com/en/terms/) ([Japanese](https://hololivepro.com/terms/)). All in-game icons and graphics are provided as SVG assets.

This project was created with respect for and inspiration from [the prior fan-made puzzle by @kutudendosi](https://x.com/kutudendosi/status/2130149941792432480).

## License

Apache-2.0
