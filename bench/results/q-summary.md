# Quiet benchmark session, 2026-12-15 (19:11 to 19:56 UTC)

Three versions, the same bench code (bench/ from perf/round3 at 7edddba) and the same settings: `--latency 20` (40 ms per Supabase round trip), `--auth hs256` (the default, as hosted), 7 runs per page. Nothing else ran. Apple M5, 10 cores, 16 GB. No failed samples in any run, and no Playwright failure note.

- main: 2389ae6, the commit both branches build on. origin/main has since gained f5d8b76 (a Next patch bump); 2389ae6 was used so the dependencies match (package-lock.json is identical across all three commits).
- base: 11b5894, feat/us-only-mode (PR #178).
- head: 7edddba, perf/round3 (all perf rounds stacked on base).

Files here: `q-main-lat20-20261215-1915.json`, `q-base-lat20-20261215-1923.json`, `q-head-lat20-20261215-1931.json`, `q-base-scale10-lat20-20261215-1939.json`, `q-head-scale10-lat20-20261215-1948.json` (plus each `.md`), the compares `q-compare-main-to-base.md`, `q-compare-base-to-head.md`, `q-compare-main-to-head.md`, `q-compare-base-scale10-to-head-scale10.md`, the run logs `q-run-*.log` and the overlay proofs `q-overlay-main.txt`, `q-overlay-base.txt`. Only the four compares and this summary are committed in `bench/results`. The results and their `.md` summaries (thousands of lines of raw samples each), the run logs and the overlay proofs stay outside the repo; `bench/results` is git-ignored apart from these files.

## Biggest gains, base to head (scale 1, medians)

The writes now show their result before the server answers (shownMs), so they gain the most:

| What | Base | Head | Gain |
| --- | --- | --- | --- |
| Review: accept a group, shown | 450 ms | 8 ms | -442 ms |
| Review: mark a transfer, shown | 347 ms | 4 ms | -343 ms |
| Budget: save an amount, shown | 344 ms | 4 ms | -340 ms |
| Transactions: recategorize, shown | 345 ms | 5 ms | -340 ms |
| Rules: add a rule, shown | 299 ms | 5 ms | -294 ms |
| Settings: add a category, shown | 294 ms | 4 ms | -290 ms |

Next biggest, by kind:

- Sidebar navigation between routes already visited: 150 to 277 ms down to 4 to 13 ms (for example settings to accounts 277 to 11 ms, transactions to overview 257 to 5 ms). The first visit from the Overview still costs 151 to 188 ms.
- Budget: switch to the combined view, 198 to 6 ms (-192).
- Settled writes (server's answer landed): accept a group 450 to 272 ms (-178), recategorize 345 to 179 ms (-166), mark a transfer 347 to 204 ms (-143), save an amount 344 to 209 ms (-135).
- Cold page loads: Accounts 289 to 178 ms (-111), Overview 274 to 178 ms (-96), Budget 227 to 175 ms (-52), Transactions 236 to 185 ms (-51), Review 238 to 195 ms (-43).
- Verify code to Overview: 627 to 545 ms (-82).
- Overview transfer size: 391 KB to 295 KB (-25%).

At scale 10 (5,052 rows for the fake owner) the read gains roughly double: Overview cold 446 to 187 ms (-259), Review cold 587 to 289 ms (-298), Accounts cold 403 to 181 ms (-222), accept a group settled 1,262 to 434 ms (-828) and shown 1,262 to 44 ms, mark a transfer settled 631 to 207 ms (-424), verify code to Overview 807 to 550 ms (-257).

## Slower, base to head

- Settings: add a category, settled: 294 to 303 ms (+9 ms, +3%). Its shown time fell to 4 ms, but the server's answer did not get faster. Traced afterwards: noise. The action and the page Next renders into its response make the same 7 Supabase calls in 5 serial round trips at base and head (a recording-client count, and the db rows here agree: 4 REST and 3 Auth from server at head; base adds 24 Auth calls from background re-prefetches after the response). The same base code measured 294 ms at scale 1 and 301 ms at scale 10, and base to head at scale 10 is +3 ms. It's the one write whose settle the perf rounds didn't shorten.
- Database time per load rose while round trips fell: Review pages 3.8 to 6.8 to 8.1 ms of Postgres time, accept a group 9 to 17 ms, mark a transfer 5.3 to 9.7 ms, Overview 3.0 to 4.0 ms. Reason, from the result's own counters: the reads were split into narrow parallel requests in one round (Review page: REST calls 5 to 12, Auth calls 19 to 2, total API calls 24 to 14; accept a group: REST 13 to 26, Auth 26 to 3, total 39 to 29). More statements cost a few ms of database time, but they run in parallel and the Auth round trips are gone, so wall time drops. The perf/review notes (`budget-builder-2026-12-15-perf-review-notes.md`, lines 18, 37, 111) planned this trade.
- Within noise (+1 to +5 ms): Rules and Import page loads, login warm (11 to 14 ms), login to Enter Code, the 2,000-row import (+4 ms).
- Client JS in .next/static: 1,213 KB to 1,240 KB uncompressed (+27 KB, +2.2%) total on disk; the bytes each page sends fell (Overview -25% transferred).
- Dev loop: `npm run test` is slower in wall time because the head has 34% more tests (see the table below). Cold typecheck inside the bench (no .tsbuildinfo) 2.3 to 2.7 s, for the same reason: more files.

## The US Only cost, main to base (scale 1)

US Only adds about 50 ms to every data screen and write at 40 ms per round trip, and about 100 ms to the Overview:

- Cold page loads: Overview 176 to 274 ms (+98), Budget +50 to +52, Accounts +53 to +58, Transactions +50 to +51, Review +48 to +52, Import 122 to 171 ms (+49). Rules, Settings and login are unchanged.
- Writes: save an amount +49, recategorize +47, mark a transfer +47, accept a group 361 to 450 ms (+89); add a rule and add a category unchanged. Month, view and account switches +37 to +47.
- Verify code to Overview 527 to 627 ms (+100). CSV import +52 ms (2,000 rows) and +59 ms (10,000 rows).
- Reason: one more serial read (the owner's countries setting) before each screen's data reads: Overview REST calls 7 to 8 with the same 21 Auth calls, and the ~50 ms rise matches one more 40 ms round trip in series. The Overview (+98 ms) and verify code to Overview (+100 ms) rise by about two round trips with only one more call, which suggests the new read also holds another read back; not traced.

Main to head overall: the head wins back all of it on Overview, Budget, Transactions and Accounts (Accounts 231 to 178 ms, now faster than main), every write shows in 4 to 8 ms, and navigation is near-instant. Still slower than main: the Import page (122 to 171 ms, +49, untouched by the perf work), CSV import (+56 ms at 2,000 rows, +56 ms at 10,000), Review pages +3 to +9 ms, verify code to Overview +18 ms, and add a category settled +8 ms.

## Dev loop (each timed once after a warm-up run, with `time`, sandbox down)

| Command | main | base | head | Head vs base |
| --- | --- | --- | --- | --- |
| `npm run test` | 7.47 s (2,888 tests, 117 files) | 8.39 s (3,055 tests, 131 files) | 10.10 s (4,106 tests, 160 files) | +1.7 s, with 34% more tests: 2.75 to 2.46 ms per test |
| `npm run lint` | 2.44 s | 2.61 s | 0.51 s | -2.1 s (ESLint cache, warm) |
| `npm run typecheck` | 0.89 s | 0.89 s | 0.91 s | same (incremental, warm) |

Inside the bench (cold: lint with the head's cache already warm from the dev-loop run, typecheck with no .tsbuildinfo): test 7.9 / 8.9 / 10.2 s, typecheck 2.2 / 2.3 / 2.7 s, lint 2.9 / 3.0 / 0.9 s, next build 6.2 / 6.3 / 5.9 s for main / base / head.

## Load averages (1, 5, 15 minutes; guard limit 6 on 10 cores; never refused)

| Run | At start | Before the browser run | At end |
| --- | --- | --- | --- |
| q-main-lat20 | 3.75 3.90 3.13 | 5.11 4.26 3.29 | 1.62 2.27 2.65 |
| q-base-lat20 | 1.57 2.17 2.59 | 4.10 2.81 2.81 | 1.71 2.01 2.41 |
| q-head-lat20 | 1.44 1.90 2.34 | 3.30 2.37 2.50 | 2.32 1.88 2.18 |
| q-base-scale10-lat20 | 1.73 1.79 2.13 | 1.66 1.77 2.11 | 1.65 1.63 1.88 |
| q-head-scale10-lat20 | 1.26 1.52 1.82 | 1.60 1.60 1.84 | 1.18 1.44 1.68 |

The main run started right after the Colima VM booted, so its load was the highest; its p95s sit within a few ms of its medians, as in the other runs.

## How each version was run

Each run started its own sandbox stack from its own worktree (`npm run sandbox:up`, then `sandbox:down` before the next), with no dev server, and the bench built and served the app itself on 3100 with its proxy on 54330. Order: main, base, head, base scale 10, head scale 10. The head's results went to this folder with `--out`, so nothing was written into the head branch; its worktree is clean.

Seeded rows for the fake owner match across versions: 488 transactions at scale 1 and 5,052 at scale 10. Base and head also seed the US Only owner (all users: 1,586 and 13,732 rows), which main has no schema for.

## Overlay proof

Main lacks the countries migration and `features/settings/countries`, which the head's `sandbox/seed.setup.ts` imports, so the head's seed can't run on main. For main, the seed files came instead from e7e4d3e (perf/bench-harness: 2389ae6 plus the `--scale` seed and the bench scripts, checked with `git merge-base --is-ancestor 2389ae6 e7e4d3e`); the bench code itself is the head's. The head's bench needs only `OWNER`, `SETUP_USER`, `readTotpSecret`, `signInThroughPages`, `totpCode`, the guard, mode and status helpers, and `chaseCardFile`, which main already has. For base, the seed files came from the head, plus `sandbox/flowArgs.ts`, `snapshot.ts` and `snapshotSql.ts`, which the head's `sandbox/cli.ts` imports; the two bench scripts were added to package.json by hand, so base keeps its own `lint` script (the head's adds `--cache`, a perf change). Nothing under app/, features/, components/, lib/, supabase/, hooks/, next.config.mjs, vitest.config.ts or tsconfig.json changed: `git diff --stat HEAD -- app features components lib supabase hooks next.config.mjs vitest.config.ts tsconfig.json` printed nothing in either worktree. Each worktree's tests passed with the overlay (main 2,888, base 3,055).

Commands: `git checkout 7edddba -- bench` in both; then in qbench-main `git checkout e7e4d3e -- sandbox/cli.ts sandbox/generate.ts sandbox/seed.setup.ts package.json`, and in qbench-base `git checkout 7edddba -- sandbox/cli.ts sandbox/generate.ts sandbox/seed.setup.ts sandbox/flowArgs.ts sandbox/snapshot.ts sandbox/snapshotSql.ts` plus the package.json edit.

### qbench-main: `git diff --stat HEAD`

```
 bench/README.md                                    |    63 +
 bench/apiLog.ts                                    |   106 +
 bench/appError.test.ts                             |    73 +
 bench/appError.ts                                  |    43 +
 bench/args.ts                                      |   202 +
 bench/authCheck.test.ts                            |   178 +
 bench/bench.spec.ts                                |   847 ++
 bench/buildOutput.ts                               |    35 +
 bench/cli.ts                                       |   408 +
 bench/clickTimer.test.ts                           |   156 +
 bench/clickTimer.ts                                |   114 +
 bench/compare.test.ts                              |   153 +
 bench/compare.ts                                   |   126 +
 bench/compareCli.ts                                |    36 +
 bench/db.ts                                        |   150 +
 bench/importFile.ts                                |    50 +
 bench/latencyProxy.ts                              |   137 +
 bench/load.test.ts                                 |    27 +
 bench/load.ts                                      |    31 +
 bench/parts.test.ts                                |   189 +
 bench/playwright.config.ts                         |    30 +
 bench/result.ts                                    |   135 +
 bench/results/base-lat20-20261215-1629.json        | 10734 +++++++++++++++++++
 bench/results/base-lat20-20261215-1629.md          |   288 +
 bench/results/base-lat40-20261215-1641.json        | 10697 ++++++++++++++++++
 bench/results/base-lat40-20261215-1641.md          |   278 +
 .../results/base-scale10-lat20-20261215-1653.json  | 10684 ++++++++++++++++++
 bench/results/base-scale10-lat20-20261215-1653.md  |   278 +
 bench/results/baseline-main-20261215-1548.json     | 10581 ++++++++++++++++++
 bench/results/baseline-main-20261215-1548.md       |   284 +
 bench/results/r1-lat20-20261215-1715.json          | 10613 ++++++++++++++++++
 bench/results/r1-lat20-20261215-1715.md            |   278 +
 bench/results/r3-es256-lat20-20261215-1819.json    |  9883 +++++++++++++++++
 bench/results/r3-es256-lat20-20261215-1819.md      |   279 +
 bench/results/r3-lat20-20261215-1811.json          | 10491 ++++++++++++++++++
 bench/results/r3-lat20-20261215-1811.md            |   289 +
 bench/results/r3-scale10-lat20-20261215-1825.json  | 10439 ++++++++++++++++++
 bench/results/r3-scale10-lat20-20261215-1825.md    |   279 +
 bench/routes.ts                                    |    89 +
 bench/session.ts                                   |     2 +
 bench/signIn.setup.ts                              |    10 +
 bench/stats.test.ts                                |    65 +
 bench/stats.ts                                     |    71 +
 bench/summary.ts                                   |   197 +
 bench/tour.ts                                      |    26 +
 package.json                                       |     4 +-
 sandbox/cli.ts                                     |    14 +-
 sandbox/generate.ts                                |    30 +-
 sandbox/seed.setup.ts                              |    19 +-
 49 files changed, 90182 insertions(+), 9 deletions(-)
```

### qbench-base: `git diff --stat HEAD`

```
 bench/README.md                                    |    63 +
 bench/apiLog.ts                                    |   106 +
 bench/appError.test.ts                             |    73 +
 bench/appError.ts                                  |    43 +
 bench/args.ts                                      |   202 +
 bench/authCheck.test.ts                            |   178 +
 bench/bench.spec.ts                                |   847 ++
 bench/buildOutput.ts                               |    35 +
 bench/cli.ts                                       |   408 +
 bench/clickTimer.test.ts                           |   156 +
 bench/clickTimer.ts                                |   114 +
 bench/compare.test.ts                              |   153 +
 bench/compare.ts                                   |   126 +
 bench/compareCli.ts                                |    36 +
 bench/db.ts                                        |   150 +
 bench/importFile.ts                                |    50 +
 bench/latencyProxy.ts                              |   137 +
 bench/load.test.ts                                 |    27 +
 bench/load.ts                                      |    31 +
 bench/parts.test.ts                                |   189 +
 bench/playwright.config.ts                         |    30 +
 bench/result.ts                                    |   135 +
 bench/results/base-lat20-20261215-1629.json        | 10734 +++++++++++++++++++
 bench/results/base-lat20-20261215-1629.md          |   288 +
 bench/results/base-lat40-20261215-1641.json        | 10697 ++++++++++++++++++
 bench/results/base-lat40-20261215-1641.md          |   278 +
 .../results/base-scale10-lat20-20261215-1653.json  | 10684 ++++++++++++++++++
 bench/results/base-scale10-lat20-20261215-1653.md  |   278 +
 bench/results/baseline-main-20261215-1548.json     | 10581 ++++++++++++++++++
 bench/results/baseline-main-20261215-1548.md       |   284 +
 bench/results/r1-lat20-20261215-1715.json          | 10613 ++++++++++++++++++
 bench/results/r1-lat20-20261215-1715.md            |   278 +
 bench/results/r3-es256-lat20-20261215-1819.json    |  9883 +++++++++++++++++
 bench/results/r3-es256-lat20-20261215-1819.md      |   279 +
 bench/results/r3-lat20-20261215-1811.json          | 10491 ++++++++++++++++++
 bench/results/r3-lat20-20261215-1811.md            |   289 +
 bench/results/r3-scale10-lat20-20261215-1825.json  | 10439 ++++++++++++++++++
 bench/results/r3-scale10-lat20-20261215-1825.md    |   279 +
 bench/routes.ts                                    |    89 +
 bench/session.ts                                   |     2 +
 bench/signIn.setup.ts                              |    10 +
 bench/stats.test.ts                                |    65 +
 bench/stats.ts                                     |    71 +
 bench/summary.ts                                   |   197 +
 bench/tour.ts                                      |    26 +
 package.json                                       |     4 +-
 sandbox/cli.ts                                     |    93 +-
 sandbox/flowArgs.ts                                |    31 +
 sandbox/generate.ts                                |    35 +-
 sandbox/seed.setup.ts                              |    26 +-
 sandbox/snapshot.ts                                |   115 +
 sandbox/snapshotSql.ts                             |   166 +
 52 files changed, 90571 insertions(+), 23 deletions(-)
```

(The bench/results entries are earlier tracked result files that `git checkout 7edddba -- bench` brings along; they're data, not code.)

## Sandbox state at the end

`npm run sandbox:down` ran from the head worktree at 19:55. Colima isn't running, and nothing listens on 3100, 54330, 54321 or 54322. Every bench run stopped its own server and proxy. The qbench worktrees stay in place, uncommitted, detached:

- `.claude/worktrees/qbench-main` (2389ae6)
- `.claude/worktrees/qbench-base` (11b5894)
