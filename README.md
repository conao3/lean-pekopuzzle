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
  <a href="#rules">Rules</a> |
  <a href="#quick-start">Quick Start</a> |
  <a href="#puzzle-verification">Puzzle Verification</a> |
  <a href="#web-demo">Web Demo</a> |
  <a href="#formal-verification-in-lean-4">Formal Verification</a> |
  <a href="#repository-structure">Structure</a> |
  <a href="#license">License</a>
</p>

# pekopuzzle

Star Battle boards often come without guarantees. A board can have two solutions, or one that you reach only by guessing, and nothing on the page tells you. `pekopuzzle` accepts a board only after a solver proved in Lean 4 finds its one solution through deductions alone.

Play in the browser at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/?lang=en), or check a board with one command:

```bash
printf '4 5 2 0 1 1 2 3 1 1 2 3 3 3 2 3 3 3\n' | nix run github:conao3/lean-pekopuzzle
```

The two boards below differ in two cells. Letters are regions, and `*` marks a piece.

**Before: a board without a guarantee.** It has two solutions, so no deduction can decide between them.

```text
 Board      Solution 1   Solution 2
 C A A B    . * . .      . . * .
 C D B B    . . . *      * . . .
 C D D B    * . . .      . . . *
 C D D D    . . * .      . * . .

{"solved":false, ... ,"solution":null, ...}
```

**After: a verified board.** The solver places every piece by deduction, and `solveFlat_unique` proves that no other solution exists.

```text
 Board      Only solution
 C A B B    . * . .
 C D B B    . . . *
 C D D D    * . . .
 C D D D    . . * .

{"solved":true,"maxLevelUsed":1,"steps":16,"solution":[1,3,0,2], ...}
```

The [9x9 web puzzle](https://pekopuzzle.conao3.com) runs the same engine compiled to TypeScript by [leanfran](https://github.com/conao3/lean-leanfran). The proofs use Lean's standard library without Mathlib. Technical write-ups are available in [English](https://s.conao3.com/blog/2026/968559) and [Japanese](https://s.conao3.com/blog/2026/2ce74f).

## Rules

Place one piece in every row, column and colored region. Pieces cannot touch, even diagonally. A puzzle needs a unique solution and a sequence of deductions that a player can follow without guessing.

## Quick Start

Requires [Nix](https://nixos.org/) with flakes enabled (`flake.nix` provides Lean 4.35.0, `leanfran` 0.23.0, `leankeel`, and Node.js 24).

Run `make check` to verify the Lean toolchain version, build Lean with warnings as errors, check `web/src/_lean/Pekopuzzle/Api.ts` freshness with `leanfran generate`, check the library, CLI and audit with `leankeel`, audit axioms against `audit.expected`, typecheck and build the web app, run all Node tests, and compare the browser solver with native Lean across 15 fixed reserve puzzles, 25 generated puzzles, and negative cases.

```bash
nix develop -c npm --prefix web ci --no-audit --no-fund
nix develop -c make check
```

Run the web demo locally in development mode:

```bash
nix develop -c npm --prefix web ci --no-audit --no-fund && nix develop -c npm --prefix web run dev
```

Common maintenance targets:

```bash
nix develop -c make generate # Regenerate web/src/_lean/Pekopuzzle/Api.ts after Lean edits
nix develop -c make audit    # Refresh audit.expected from Audit.lean
nix develop -c make assay    # Mutation audit of the executable Lean checkers
nix develop -c make e2e      # Browser smoke check of the production build
nix develop -c make serve    # Preview the built production bundle on http://127.0.0.1:8765
```

`nix flake check` builds the `pekopuzzle-verify` and `web` packages in a clean sandbox and checks Nix formatting. `nix build --no-link .#web` builds the static site alone.

### Browser Smoke Check

`make e2e` builds the web app, serves `web/dist` with the rules in `web/public/_headers`, and drives it in a browser. It covers moves, undo and redo, drag, keyboard, hints, explanations, auto assist, clearing, sharing, dialogs, language and theme settings, and score backup export and import. Any script error, failed request, or Content Security Policy violation fails the run. It uses the installed Google Chrome, or the Chromium-based browser at `CHROMIUM_PATH`:

```bash
CHROMIUM_PATH=/path/to/chromium nix develop -c make e2e
```

### Native Verification CLI (`VerifyCli.lean`)

`VerifyCli.lean` builds the native Lean executable `.lake/build/bin/pekopuzzle-verify`, which `web/verify.ts` uses to differential-test the `leanfran`-generated TypeScript solver against Lean's native C backend.

Build the binary and pass one puzzle per line on stdin as `<size> <maxLevel> <n*n space-separated region IDs (row-major, 0..n-1)>` (pass `--help` for usage; invalid tokens or out-of-range region IDs emit an error JSON object and exit with status `1`):

```bash
nix develop -c lake build pekopuzzle-verify
printf '4 2 2 0 1 1 2 3 1 1 2 3 3 3 2 3 3 3\n' | .lake/build/bin/pekopuzzle-verify
```

Each line outputs a JSON object containing `solved`, `maxLevelUsed`, `steps`, `solution` (column index per row, or `null`), and the full deduction `trace` (abbreviated below):

```text
{"solved":true,"maxLevelUsed":1,"steps":16,"solution":[1,3,0,2],"trace":[{"level":1,"rule":"placeSingle","group":"G0","target":[0,1]}, ...]}
```

## Puzzle Verification

The generator grows connected regions around a solution. It searches for alternative solutions to guide local repairs. For the two hardest tiers, Lean screens candidate boards using conflict masks and the Hall rule finders.

Shared links must also contain nine regions that are each connected through shared edges. A shared board that Lean cannot verify within 10 seconds is rejected, and the worker restarts for the next request.

Both generated boards and shared links must pass `solveFlat`, which requires `0 < n` and `n * n` region IDs all strictly below `n`. Lean checks each deduction and validates the final solution. Under `0 < n`, the theorem `solveFlat_unique` guarantees uniqueness on `boardOfFlat n hpos flatRegions` for every accepted board (where all region IDs are verified in bounds without clamping). The highest deduction level in the solver trace determines the difficulty.

The automated comparison in `web/verify.ts` checks all 15 fixed reserve puzzles, five freshly generated puzzles per tier (25 generated boards), and 5 negative cases (unsolvable, multi-solution, level-capped, and out-of-range region IDs). It verifies solved status, solution coordinates, maximum level and each exported deduction in order against the native executable. It also checks each positive board with an independent brute-force solution counter (`findUpToTwoSolutions`).

## Web Demo

Live at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/?lang=en) (supports both English and Japanese via automatic browser detection, `?lang=en` / `?lang=ja`, or the in-game toggle). The screenshots below show generated sample boards using the default SVG theme.

### Initial Board (9x9 Shogi Coordinates, 9 Regions)

<img src="images/board-initial.png" width="600" alt="Initial 9x9 puzzle board" />

### Zero-Leap Logical Hints

<img src="images/board-playing-hint.png" width="600" alt="Zero-leap logical hint highlighted on the board" />

### Clear Cascade & Logic Points

<img src="images/board-cleared.png" width="600" alt="Puzzle cleared screen with score breakdown" />

### Key Features

- **Touch and mouse.** Tap to toggle × or drag to mark or erase multiple cells. Double-tap or right-click to place or remove a piece. The second tap must start on the same cell within 300 ms of releasing the first.
- **Auto assist.** The Auto menu next to the status line toggles two independent options. Auto × marks the row, column, region and neighbors of each placed piece. Auto Pekora places every piece forced by the basic rules alone (Lv1, computed by the Lean-verified `findBasicAutoPlaceFlat`), one at a time: the forcing row, column or region flashes, an arc relays from the previous piece, the piece lands, and its Auto × wave finishes before the next step. Auto Pekora never places a piece that differs from the solution, so a mistaken × only pauses it. Undo reverts the triggering move together with its chain.
- **Keyboard and history.** Tab to the board, move with the arrow keys, or jump to either end of the row with Home and End. Toggle × with Space and place or remove a piece with Enter. Use the header buttons, Z to undo, or Y or Shift+Z to redo. A drag or an Auto Pekora chain is one board change, and the last 500 changes can be undone. Undo and redo do not change your points or lives. Each cell announces its coordinates, region and mark.
- **Hints (H).** A mistaken cross takes priority. Lv1 basic rules come next: a forced placement in a group with one open cell, then the conflict exclusion from a placed Pekora that rules out the most unmarked cells. Only when no Lv1 move exists does the game choose the Lv2+ deduction that rules out the most unmarked cells within the selected level limit. Ties favor simpler rules. The hint card saves its level limit in the browser.
- **Last move (E).** The game shows a direct deduction, a sequence of steps, a mistaken cross or a message that no explanation was found. Press H or E again to close the corresponding card. The game caches hints by level limit for the current board and explanations for the last move.
- **Scoring.** A placement earns points for the level of its explanation, including when it replaces a cross. A manual cross earns points only for a direct deduction. Each mark on each cell earns points at most once per attempt. Clearing the board awards 10 points for each remaining unmarked cell eligible for credit.
- **Local records.** The star button downloads scores and settings as JSON and restores them from that file. The file excludes the board in play. Restoring accepts only a file with the exact exported structure and asks for confirmation before it lowers any score. Reload other open tabs of the game afterwards. If a save warning appears, download the file before closing the tab. The game preserves the original score record under `pekopuzzle_progress_v1.original` before updating or replacing an existing save, and never overwrites that copy. Unreadable records stay untouched until you restore a backup.
- **Sharing.** The menu and clear overlay offer a link containing a 44-character Base64url board code (`?b=...`).
- **Difficulty.** The five tiers are `peko` (Lv1), `easy` (Lv2), `normal` (Lv3), `hard` (Lv4 Hall) and `pekora` (Lv5 Mixed Hall). A worker prepares one puzzle per tier in the background, then a second `pekora` puzzle. After 2.5 seconds (4 seconds for `pekora`) or a worker failure, the game verifies one of three reserve boards for the requested tier. A separate worker handles scoring, hints, explanations and shared links.
- **Display.** Choose English or Japanese coordinates, a pastel or Color Universal Design palette and optional geometric region patterns.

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

### Mutation Audit

`audit/` is a separate Lake package that uses [leanassay](https://github.com/conao3/lean-leanassay) to check that the theorem statements pin down the executable code. `make assay` mutates each audited definition and fails if a mutant still satisfies its theorems. It covers the adjacency, group, slot, conflict, distinctness and solution checks and the flat state writes. `checkActionB_sound` and other theorems about `Step` are outside this audit because their statements are not executable.

### Trusted Computing Base

- **Lean 4 kernel and standard axioms**: Subsets of `[propext, Classical.choice, Quot.sound]` (pinned in `audit.expected`).
- **Lean native C backend and `VerifyCli.lean`**: Compiles `pekopuzzle-verify`, trusted as the reference executable in differential testing (`web/verify.ts`).
- **`leanfran` transpiler and runtime (`leanfran@0.23.0`, declared in `flake.nix` and `web/package.json`)**: Trusted for IR-to-TypeScript translation and runtime execution, verified for freshness by `make check-generate` and cross-checked across 40 positive puzzles (15 reserve + 25 generated) and 5 negative cases against `pekopuzzle-verify` in `web/verify.ts`.
- **`leankeel` static source verifier**: Trusted to enforce the six deny rules in `leankeel.toml` across `Pekopuzzle.lean`, `Pekopuzzle/`, `VerifyCli.lean`, and `Audit.lean`.
- **Handwritten TypeScript glue and browser JavaScript engine**: `web/src/generator.ts` (`verifyPuzzle`), `web/src/shareCode.ts`, worker coordination, and UI interpretation of `solved`, executed by the host JavaScript engine. The `Content-Security-Policy` in `web/public/_headers` limits the page to its own scripts, workers and styles. Region growth, local repair and `findUpToTwoSolutions` only propose or cross-check candidates; Lean's `Pekopuzzle.solveFlat` enforces uniqueness and deduction-only solvability.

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
- `web/`: Vite + TypeScript web application (`src/`, `public/`, `e2e/`, `cloudflare.config.ts`, `verify.ts`). `src/main.ts` starts the UI modules, which share the state in `src/state.ts`

## Name

`lean-pekopuzzle` combines `lean-` (the Lean 4 formal verification engine) with `pekopuzzle` (the Pekora-themed logic puzzle web demo).

## Derivative Work Notice & Guidelines

The web demo in this repository is an unofficial, free, ad-free fan-made puzzle created in accordance with Cover Corp.'s [hololive production Derivative Works Guidelines](https://hololivepro.com/en/terms/) ([Japanese](https://hololivepro.com/terms/)). All in-game icons and graphics are provided as SVG assets.

This project was created with respect for and inspiration from [the prior fan-made puzzle by @kutudendosi](https://x.com/kutudendosi/status/2130149941792432480).

## License

Apache-2.0
