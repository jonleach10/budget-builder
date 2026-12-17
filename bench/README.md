# Benchmark

A repeatable benchmark of the whole app, run against the local sandbox in production mode with synthetic rows only. Use it before and after a performance change, on the same machine, and compare the two results.

## Run it

From a worktree with no `.env.local`, with the sandbox's stack up (`npm run sandbox:up`) and port 3100 free:

```sh
npm run bench -- --label baseline-main
npm run bench -- --label baseline-main --scale 10
npm run bench -- --label baseline-main-lat0 --latency 0
npm run bench:compare -- bench/results/<before>.json bench/results/<after>.json [--out <file>.md]
```

A full run at scale 1 takes about 25 minutes. Each run:

1. Times `next build` from a clean `.next`, then `npm run test`, `npm run typecheck` (with no `.tsbuildinfo`) and `npm run lint`.
2. Reseeds the sandbox (`sandbox:seed`, at `--scale` if given) and copies the seeded rows into a `bench_snapshot` schema.
3. Serves the build with `next start` on port 3100, in its own process group, as `sandbox:prod` does, and stops it at the end.
4. Signs the fake owner in through the real pages, with a TOTP code, then runs `bench/bench.spec.ts` in WebKit (Desktop Safari).
5. Writes `bench/results/<label>-<YYYYMMDD-HHMM>.json`, with every raw sample, and a Markdown summary next to it. The folder is git-ignored: commit a compare or a summary, never the raw results.

## What it measures

| Section | What | Default runs |
| --- | --- | --- |
| `pages` | Every route (`bench/routes.ts`), cold (a new browser context each load) and warm (the same context, loaded again): TTFB, DOMContentLoaded, load, content ready, transferred bytes, JS bytes, requests. Also the first hit of each route after the server starts. | `--runs 7` |
| `nav` | A sidebar click from every main route to every other, as one walk that visits each pair once: click to target content visible. Then the first Accounts click in a new tab with an account remembered, straight away and after a hover whose fetch has landed. | `--nav-runs 3` |
| `interactions` | Save a budget amount, recategorize a row, add a rule, accept a review group, mark a transfer, add a category, change the month, view, period and account: click to settled. The six writes show their result before the server answers, so each has two times: `shownMs`, click to the result on screen, and `settledMs`, click to the server's answer landing (a notice, a dialog closing, a button no longer busy). The others have `settledMs` alone. A run fails only on the app's own error UI, not on Next's route announcer (`bench/appError.ts`). Rows are restored before each run that saves. | `--interaction-runs` (as `--runs`) |
| `import` | Upload a made-up Chase card CSV and import it: Import click to Import Finished. | `--import-runs 3`, `--import-sizes 2000,10000` |
| `auth` | Log In to Enter Code, Verify Code to Overview, and Log In to Set Up Authenticator. | `--auth-runs 5` |
| `db` | Database statements and time per page and per action (pg_stat_statements, by role) and Supabase API calls from the server and the browser (the gateway's access log). | `--db-runs 3` |
| `build` | Wall time of `next build`, test, typecheck and lint, and the build's route table. | once |
| `shots` | Full-page screenshots of every route at laptop and phone width. Only with `--shots <folder>`. | once |

"Content ready" is the first animation frame where the route's main content element is visible, measured by the page's own clock from the start of navigation. Each route's element is in `bench/routes.ts`.

## Options

- `--scale <n>`: seed about n times the default rows, over about √n times the months with about √n times the rows each. The default seed is unchanged. The seed imports all its files in one upload, which Next limits to about 1 MB, so scales above about 15 need the seed to import in parts first.
- `--auth hs256|es256`: how the app's token checks reach Auth. `hs256`, the default, matches hosted: the hosted project signs sessions with a legacy HS256 secret, so every `getClaims()` calls Auth (`GET /auth/v1/user`), one round trip per check. The sandbox signs ES256, so `getClaims()` would check tokens locally with no Auth call. In `hs256` the latency proxy answers Auth's key set request (`/auth/v1/.well-known/jwks.json`) itself, at once, with no keys, and `getClaims()` falls back to the same Auth call that an HS256 token makes, through the proxy's delay. The app, its token check and the stack's Auth settings don't change. `es256` keeps the local check, which is what hosted would do after moving to asymmetric signing keys (P01). Results from before this option checked tokens as `es256`, and `bench:compare` says when two runs differ in it, or in latency.
- `--max-load <n>` and `--allow-busy`: a run refuses to start when the 1-minute load average is above `<n>`, by default 0.6 of the cores (6 on a 10-core Mac), since a busy machine skews every timing. `--allow-busy` starts anyway, with a warning in the output and in the result's notes. The result records the load average at the start, before the browser run, and at the end.
- `--latency <ms>`: the delay `bench/latencyProxy.ts` adds between the app and the local Supabase, 20 by default, which is hosted Supabase from a laptop (about 40 ms a round trip). `--latency 0` adds none. The proxy listens on 127.0.0.1:54330 only and forwards only to the sandbox's API port, and waits `<ms>` on each request and again on each response, so each round trip gains twice `<ms>`. Next writes the Supabase URL into the build for both the server and the browser, so the browser's sign-in calls go through it too. The seed doesn't.
- `--only <sections>` and `--skip <sections>`: comma-separated section names from the table. The app is always built, since the server serves that build, but `--skip build` leaves out the timings.
- `--keep-server`: leave production mode running at the end. `npm run sandbox:down` stops it.
- `--out <folder>`: where to write results, `bench/results` by default.

## Noise

- Everything shares one Mac: the Next server, WebKit, Playwright, and the Supabase VM (2 CPUs, 4 GB). Close other heavy apps, and compare only runs from the same machine.
- Local Supabase answers in well under a millisecond, so serial round trips cost far less than they would on hosted. The default `--latency 20` adds that cost back; results from before this default ran at 0 unless they passed `--latency`, and `bench:compare` says when two runs differ in it. With the default `--auth hs256`, the proxy runs even at `--latency 0`, so Auth's calls are counted as hosted makes them.
- Next prefetches sidebar links after a page loads. Byte counts stop at load and content ready, so they leave those out.
- The sign-in before the benchmark already loads `/login`, `/login/mfa` and the Overview once, so their first hits aren't the server's very first.
- Times are at laptop width only.

## Files

- `cli.ts` runs everything. `bench.spec.ts` is the browser half, and `signIn.setup.ts` signs in first.
- `latencyProxy.ts` adds the latency and, in `--auth hs256`, answers the key set. `authCheck.test.ts` runs the real `getClaims()` through its rule. `load.ts` decides whether the machine is quiet enough to start.
- `stats.ts`, `result.ts`, `summary.ts` and `compare.ts` summarize and compare results. `compareCli.ts` is `bench:compare`.
- `db.ts` snapshots and restores rows and reads the counters, through `docker exec` on the sandbox's own containers.
- `apiLog.ts` reads the gateway's log and pg_stat_statements output. `tour.ts` plans the navigation walk. `importFile.ts` writes the import's CSV. `buildOutput.ts` reads `next build`'s route table.
