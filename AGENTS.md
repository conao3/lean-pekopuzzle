# AGENTS.md

`lean-pekopuzzle` proves deduction-rule soundness and unique solvability for 1-Star Star Battle puzzles in Lean 4, compiles the solver to browser TypeScript via `leanfran` (`conao3/lean-leanfran`), and hosts the web demo ("Find Pekora", https://pekopuzzle.conao3.com/).

## Structure and Rules

- The default branch is `master`.
- Keep all documentation, source code, comments, HTML defaults, and messages in English, with localized UI strings isolated in `web/src/i18n.ts`.
- Never use middle dots (U+30FB, U+00B7) or em dashes (U+2014) in UI strings, responses, or documentation.
- Treat `Pekopuzzle/` (Lean 4) as the single source of truth for deduction logic, uniqueness checks, move classification, and hints, and generate `web/src/_lean/Pekopuzzle/Api.ts` with `leanfran generate`. Never duplicate solver logic by hand in TypeScript.
- Do not hand-edit generated files under `web/src/_lean/`. Run `make generate` after modifying Lean files.
- Deploy with `web/cloudflare.config.ts` (assets-only, no Worker script) via `cf --profile personal deploy dist` after user confirmation.

## Verification Commands

Use `nix develop` for Lean, leankeel and Node.js. Keep the library, verification CLI and axiom audit under all six deny rules in `leankeel.toml`.

```bash
make check    # Strict Lean build + leankeel + axiom audit + Vite build + leanfran TS vs native Lean cross-check
make generate # Regenerate web/src/_lean/Pekopuzzle/Api.ts with leanfran
make deploy   # Vite build + cf --profile personal deploy dist
```
