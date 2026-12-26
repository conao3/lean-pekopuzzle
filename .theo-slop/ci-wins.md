# CI execution time

One measured opportunity in .github/workflows/ci.yml. Both make check and
make e2e run npm --prefix web run build in the same checkout. The intervening
assay targets a separate Lake package. Reuse the checked dist directory by
running node web/e2e/smoke.ts in the final Nix shell. Keep make e2e standalone.

Three consecutive successful builds in Codex Cloud with Node v24.22.3 and
installed dependencies took 2.508, 2.568 and 2.684 seconds (Bash time, concurrent
unit suite). Estimated saving per successful job is one build, median 2.568 s
locally. All 11 smoke checks pass against existing dist with CHROMIUM_PATH=/usr/bin/chromium.
This estimate excludes queue time and Nix shell startup. Hosted runner timing is unknown.

PR cancellation by ref and a 60-minute timeout are present. Both action references
use release tags. No serial job cap or direct Cargo tool compilation appears.
There is no explicit cross-run Nix or npm cache. The default derivation is also
a flake check, so nix build may reuse the store. Make check and check-generate
repeat lake build --wfail with incremental outputs. No measured savings assigned
to these paths. Nix and Lake are unavailable in this VM.

Workflow unchanged. WORKFLOW_ACTIONS_LOCK_NEEDED: no
