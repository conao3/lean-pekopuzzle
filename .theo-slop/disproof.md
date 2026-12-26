# Stage 2 independent disproof

Reviewed `e70406daac516c6dc14d11598e9580334c715bb4` against the Stage 1 API snapshot.

**4 survived, 3 disproved, 0 vetoed.** Counts cover audit.json S1 through S7. Supplemental leads are separate. Only the two reports change. All public symbols, generated bindings, tests and workflows remain intact.

GitHub API source inspection and isolated JavaScript checks. Cloud provisioning failed with HTTP 429. No local Lean, Node suite, Nix or Chromium rerun. Stage 1 timings and passes are historical only.

## Victim sleeps

No timeout or cancellation victim child sleeps among the three browser waits. logicWorker.test.ts:227 and puzzlePool.test.ts:159,203 advance mock timers. Leave those deadlines intact.

## Audit decisions

### S1 (survived)

`VerifyCli.lean:35-40,69-75`

VerifyCli.lean promises exit 1 for unknown arguments. The first contains check returns 0 for both --bad --help and -h --bad before the error branch. Help precedence could be deliberate, but the usage text gives no exception. Reject unknown tokens even alongside help. Preserve standalone help on stdout, recognized-only combinations, and stdin JSON processing with no flags. README.md:103-111 documents help and web/verify.ts:75 passes an empty argument list, so its negative board cases cannot catch this. Check both orders and both aliases.

### S2 (disproved)

`Pekopuzzle/Api.lean:693-700,731-738`

The shared rejection checks are live. Level 4 projects and deduplicates groups before hallCandidates. Level 5 retains coordinates for searchSlotCover. Collapsing two cells with one projection loses possible mixed slots. A smaller helper could preserve both but offers only cosmetic savings. Proofs unfold the families at lines 817 and 835. Preserve explainExclude, classifyExclude, the generated flat APIs, scoring in logicDispatch.ts and explanations in generator.ts. web/hints.test.ts exercises Hall hints and explanation caching.

### S3 (disproved)

`web/src/render.ts:325-333,351-359`

Both pending views supply null level and empty legend. Assigning className clears the previous level class and textContent replaces the old child span in either direction. Only numbered views append a new span. The chain list and apply controls differ by mode. No stale display or redundant execution in one render. Extraction alone is low signal. Keep render and both view types intact. smoke.ts:122-143 exercises both modes but does not assert pill transitions.

### S4 (survived)

`web/shareCode.test.ts:19-36 and web/src/shareCode.ts:28-45`

The test copies a whole byte and alphabet packing routine for just three constant inputs. Calling encodeBoardCode would lose the out-of-range cases. Replace only the private fixture machinery with independently derived literal vectors for 9^81 minus one, exactly 9^81 and plus one. I padded each binary integer to 264 bits and mapped 44 successive six-bit groups to Base64url. All matched the test helper. The common prefix is AbK293oni00J1v2BgqeYfLpcwclBldBdwHhsAGX423y and the last characters are I, J and K respectively. Keep all null assertions, reserve round trips and browser-safe exports used by share.ts and generator.ts. Null alone cannot distinguish overflow from missing regions.

### S5 (disproved)

`web/e2e/smoke.ts:148`

solve observes sweep completion, which can coincide with setting clearedAt in clearSequence.ts:170-172. pointer.ts:273-277 silently ignores Share clicks for 450 ms thereafter. CSS enables pointer events on active actions (styles.css:1141), and Playwright cannot observe this handler guard. A stable early click can produce no toast. Keep the 500 ms buffer.

### S6 (survived)

`web/e2e/smoke.ts:155`

Keep the initial Share delay and the active toast, clipboard URL and saved count checks. Their success proves the Share handler passed the same 450 ms guard used by Next (pointer.ts:273-285). Neither 2200 ms timer in share.ts blocks Next. The toast ignores pointer input (styles.css:2528) and game.ts:80-87,165-172 resets the copied button on puzzle replacement. Click Next immediately and retain the loaded, uncleared postcondition. Removes 2300 ms of scheduled delay without changing timer behavior.

### S7 (survived)

`web/e2e/smoke.ts:281`

Use a deterministic mark before deleting the 300 ms wait. The fresh context seeds only progress and backup. preferences.ts and state.ts default both assists off. game.ts:264-292 renders x synchronously via render.ts:263-265 and boardView.ts:89-91. With no wave source or auto placement, autoAssist.ts:198-205 returns false, covered by autoAssist.test.ts:334. An arbitrary (0,0) can still queue asynchronous scoring that races scores.replace and the 500 point assertion. Exclude (0, solutionCols[0]) via the existing solution helper so game.ts:135-136 skips scoring. Assert that cell is x and isAutoAssisting is false before snapshotting. Keep the full marks comparison and imported settings checks. progressUi.ts:81-82 suppresses immediate placement on restore.

## Supplemental leads

### CI (survived)

`ci-wins.md`

ci.yml runs make check, make assay and make e2e sequentially in one checkout. Makefile builds the web app twice. The intervening assay builds the separate audit package. web/package.json repeats two typechecks and Vite. smoke.ts:13-20 serves existing web/dist. In CI only, invoke node web/e2e/smoke.ts in the final Nix shell after successful check and assay. Keep standalone make e2e building from scratch. One build avoided. No hosted timing claim or action reference change.

### Runtime (survived)

`10wh.md`

Only for internal repair on dense 9x9 grids with region IDs 0 through 8. generator.ts:497-528 exports a size-generic counter used by web/verify.ts:122,150. On [[0]] it returns [[0]] while prototype B throws. Never replace the generic export unconditionally. Keep the original as the independent oracle and fallback. Use the specialized path only on guaranteed inputs in repairTowardUnique. Preserve ascending column order, two-solution cutoff and Lean acceptance. No whole-generator speedup established.

## Independent counter check

Isolated V8, Date.now milliseconds. Type annotations and export removed from A. B from 10wh.md. Decode RESERVE in declaration order outside timing. One warmup batch each, then eight alternating AB and BA pairs starting AB. Each batch counts 30 passes over 15 grids. Ordered arrays matched on all 15 plus all-zero and row-index grids covering zero and multiple solutions. Each timed batch returned 450 solutions total.

| Pair | A (ms) | B (ms) | A/B |
| ---: | ---: | ---: | ---: |
| 1 | 766 | 386 | 1.984 |
| 2 | 743 | 384 | 1.935 |
| 3 | 736 | 383 | 1.922 |
| 4 | 745 | 385 | 1.935 |
| 5 | 741 | 388 | 1.910 |
| 6 | 756 | 384 | 1.969 |
| 7 | 743 | 384 | 1.935 |
| 8 | 737 | 382 | 1.929 |

Median paired ratio 1.935x. Minimum 1.910x. These results cover the counter alone.

WORKFLOW_ACTIONS_LOCK_NEEDED: no
