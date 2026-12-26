# Stage 1 audit

Stage 1 review only. Full-file automated scan of 95 tracked text files (52,456 lines), including generated TypeScript, Lean proofs, mutation checks and browser tests. Manual review of flagged paths. Duplicate search uses seven stripped lines with over 150 non-space-edge characters in handwritten Lean and TypeScript. Assertion, wrapper, reference and timer scans are heuristic.

No confirmed vacuous tests, redundant wrappers, code-restating comments or dead legacy paths. The buggy adjacency predicate supports the soundness counterexample. Worker timeout tests use mock timers. The three browser waits total 3.1 seconds of scheduled delay, with actual removable time unverified. No victim-process sleeps flagged.

## S1  CLI contract

VerifyCli.lean:35-40,69-75

The help promises exit 1 for unknown arguments. The presence of --help or -h anywhere returns 0 before validation. Check pekopuzzle-verify --bad --help and both standalone help flags on a Lean host. Static finding.

## S2  Duplicate logic

Pekopuzzle/Api.lean:693-700,731-738

Both exclusion finders reject groups containing the target or a placement and collect non-excluded cells. Compare a shared open-cell filter against both levels. Keep projection and mixed slot search distinct.

## S3  Duplicate logic

web/src/render.ts:325-333,351-359

Hint and explanation branches repeat the pill class, text, level span and legend updates. Verify transitions from numbered to pending views in both modes.

## S4  Duplicate test logic

web/shareCode.test.ts:19-36 and web/src/shareCode.ts:28-45

The raw integer fixture repeats byte extraction and Base64url packing. Check against an independent Node Buffer base64url encoding, preserving 33-byte padding and out-of-range inputs.

## S5  Fixed wait

web/e2e/smoke.ts:148

500 ms after solve already observes clear and sweep completion. Check whether Playwright actionability suffices for the share button during overlay animation.

## S6  Fixed wait

web/e2e/smoke.ts:155

2300 ms before Next exceeds the 2200 ms toast and copied-state timers in share.ts. Verify whether Next needs either reset and wait on the relevant class if required.

## S7  Fixed wait

web/e2e/smoke.ts:281

300 ms before the import snapshot. Check the first cell mark and completion of any assist sequence before recording the board.
