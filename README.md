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
  <a href="#quick-start">Quick start</a> |
  <a href="#web-demo">Web demo</a> |
  <a href="#formal-verification">Verification</a> |
  <a href="#development">Development</a> |
  <a href="#license">License</a>
</p>

# pekopuzzle

Star Battle boards often ship without guarantees: a board can have two solutions or require guessing, and nothing on the page tells you. `pekopuzzle` accepts a board only after a solver proved in Lean 4 finds its unique solution through deductions alone. The same verified engine powers the [9x9 web puzzle](https://pekopuzzle.conao3.com/?lang=en), compiled to browser TypeScript via [leanfran](https://github.com/conao3/lean-leanfran).

## Quick start

Play immediately at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/?lang=en), or verify a board from the command line:

```bash
printf '4 5 2 0 1 1 2 3 1 1 2 3 3 3 2 3 3 3\n' | nix run github:conao3/lean-pekopuzzle
```

The two boards below differ in two cells (letters are regions, `*` marks a piece):

**Before: unverified board** (two valid solutions, so no deduction can decide between them)

```text
 Board      Solution 1   Solution 2
 C A A B    . * . .      . . * .
 C D B B    . . . *      * . . .
 C D D B    * . . .      . . . *
 C D D D    . . * .      . * . .

{"solved":false, ... ,"solution":null, ...}
```

**After: verified board** (every piece placed by deduction; `solveFlat_unique` proves no other solution exists)

```text
 Board      Only solution
 C A B B    . * . .
 C D B B    . . . *
 C D D D    * . . .
 C D D D    . . * .

{"solved":true,"maxLevelUsed":1,"steps":16,"solution":[1,3,0,2], ...}
```

## Web demo

Place one piece in every row, column, and colored region with no touching pieces (even diagonally). Live at [pekopuzzle.conao3.com](https://pekopuzzle.conao3.com/?lang=en) in English and Japanese (`?lang=en` / `?lang=ja`).

<img src="images/board-initial.png" width="420" alt="Initial 9x9 puzzle board" />
<img src="images/board-playing-hint.png" width="420" alt="Zero-leap logical hint highlighted on the board" />
<img src="images/board-cleared.png" width="420" alt="Puzzle cleared screen with score breakdown" />

- **Five verified tiers**: `peko` (Lv1), `easy` (Lv2), `normal` (Lv3), `hard` (Lv4 Hall), and `pekora` (Lv5 Mixed Hall), rated by the highest deduction level in the solver trace.
- **Zero-leap hints (`H`) and explanations (`E`)**: Every hint and move explanation comes from a Lean-proved deduction step (`findHintAction_sound`, `explainMark_sound`).
- **Auto assist & controls**: Optional Auto `×` and Lv1 Auto Pekora (`findBasicAutoPlace_sound`), touch/mouse/keyboard input, 500-step undo/redo, JSON score backup, and 44-character `?b=...` share links.
- **Accessible display**: English or Japanese Shogi coordinates, pastel or Color Universal Design palette, and optional geometric region patterns.

## Formal verification

17 theorems in Lean 4 (using only Lean's standard library, without Mathlib) prove deduction soundness across Levels 1 to 5 (`step_sound`, `steps_sound`), uniqueness of solved boards (`solveFlat_unique`), hint/explanation/auto-assist soundness, and a 4x4 counterexample showing why omitting `q ≠ p` breaks Level 3. `web/verify.ts` differential-tests the generated TypeScript solver against the native Lean binary (`pekopuzzle-verify`) across 40 positive puzzles and 5 negative cases.

See [docs/verification.md](docs/verification.md) for the full 17-theorem table, trusted computing base, mutation audit (`leanassay`), CLI usage, controls reference, and repository structure. Technical write-ups: [English](https://s.conao3.com/blog/2026/968559) | [Japanese](https://s.conao3.com/blog/2026/2ce74f).

## Development

Requires [Nix](https://nixos.org/) with flakes enabled (`flake.nix` provides Lean 4.35.0, `leanfran` 0.23.0, `leankeel`, and Node.js 24):

```bash
nix develop -c npm --prefix web ci --no-audit --no-fund
nix develop -c make check
nix develop -c npm --prefix web run dev
```

Additional targets: `make generate` (regenerate TypeScript from Lean), `make audit`, `make assay` (mutation audit), `make e2e` (browser smoke check), `make serve`, and `nix flake check`.

## Derivative work notice

The web demo is an unofficial, free, ad-free fan-made puzzle created in accordance with Cover Corp.'s [hololive production Derivative Works Guidelines](https://hololivepro.com/en/terms/) ([Japanese](https://hololivepro.com/terms/)). Created with respect for and inspiration from [the prior fan-made puzzle by @kutudendosi](https://x.com/kutudendosi/status/2130149941792432480).

## License

[Apache-2.0](LICENSE)
