# AGENTS.md

`lean-pekopuzzle` proves deduction-rule soundness and unique solvability for 1-Star Star Battle puzzles in Lean 4, compiles the solver to browser TypeScript via `leanfran` (`conao3/lean-leanfran`), and hosts the web demo ("Find Pekora", https://pekopuzzle.conao3.com/).

## Structure and Rules

- The default branch is `master`.
- Keep all documentation, source code, comments, and messages in English, with localized UI strings isolated in `web/src/i18n.ts`. The static body of `web/index.html` (`<html lang="ja">`) ships the Japanese strings of `web/src/i18n.ts`; `web/src/staticText.ts` maps them to element IDs and `web/seo.test.ts` checks that they match.
- Serve both languages from one route with `?lang=ja` / `?lang=en`, and keep the one-line compact footer.
- Never use middle dots (U+30FB, U+00B7) or em dashes (U+2014) in UI strings, responses, or documentation.
- Treat `Pekopuzzle/` (Lean 4) as the single source of truth for deduction logic, uniqueness checks, move classification, and hints, and generate `web/src/_lean/Pekopuzzle/Api.ts` with `leanfran generate`. Never duplicate solver logic by hand in TypeScript (the brute-force solution counter `findUpToTwoSolutions` in `web/src/generator.ts` is an independent candidate-repair and test oracle, not a replacement solver; Lean's `solveFlat` remains the sole acceptance gate).
- Do not hand-edit generated files under `web/src/_lean/` or `.github/workflows/actions.lock`. Run `make generate` after modifying Lean files and `gh actions-lock` after changing `uses:` references.
- Update `npmDepsHash` in `flake.nix` with the hash that `nix build --no-link .#web` reports after changing `web/package-lock.json`.
- Keep UI state shared between modules in `web/src/state.ts`, and register event listeners in the `init*` functions called by `web/src/main.ts`.
- Keep the page working under the `Content-Security-Policy` in `web/public/_headers` (no inline scripts, inline styles, or external origins). `make e2e` serves the build with these headers and fails on any violation.
- Deploy with `web/cloudflare.config.ts` (assets-only, no Worker script) via `cf --profile personal deploy dist` after user confirmation.

## Verification Commands

Use `nix develop` for Lean, leanfran, leankeel and Node.js. Keep the library, verification CLI and axiom audit under all six deny rules in `leankeel.toml`. Run `nix fmt` after editing Nix files, and `nix flake check` to build the packages and check formatting.

```bash
make check    # Lean toolchain check + strict Lean build + leanfran freshness + leankeel + axiom audit + Vite/TS check + Node tests + native cross-check
make assay    # Mutation audit of the executable Lean checkers (separate Lake package in audit/)
make e2e      # Browser smoke check of the production build under the production headers
make generate # Regenerate web/src/_lean/Pekopuzzle/Api.ts with leanfran
make serve    # Preview production web build locally
make deploy   # Run make check + Vite build + cf --profile personal deploy dist
```
