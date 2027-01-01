## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

## Local sandbox

The sandbox runs the real app on a local Supabase with made-up rows, so a screen can be checked without touching real data. On a Mac it needs Colima and Docker (`brew install colima docker`), and `npx playwright install webkit` once.

Run it from a worktree that has no `.env.local`. The commands refuse to start if it has one, because that file points at the hosted project.

```bash
npm run sandbox:start   # starts everything from cold, on http://127.0.0.1:3100
npm run sandbox:flows   # resets the rows and runs the browser checks
npm run sandbox:flows -- budget.spec.ts   # runs one spec file, after the sign-in step
npm run sandbox:shot -- "/transactions?month=2026-10" --phone
npm run sandbox:code -- owner   # copies the owner's current sign-in code, for signing in by hand
npm run sandbox:restore # from a running sandbox: restores made-up rows as docs/restore.md says, then logs in
npm run sandbox:down    # stops it and frees its memory
```

The default seed ends with a copy of its rows, and of the fake users' authenticators, inside the local database. `sandbox:flows` puts that copy back in about a second, and checks every table's row count and checksum against the seed's, instead of resetting the database and seeding again. It seeds afresh when there's no copy, when the copy was made on another day or by different seed, import or migration code, when the check fails, or with `--reseed`. Any reset, such as `sandbox:seed` or `sandbox:weird`, drops the copy.

Rows come from `sandbox/generate.ts` and go through the real import. A fake owner signs in at the real login and MFA pages. A second fake user, `second-user@sandbox.invalid`, has its own MFA and owns no rows, so the owner's rows can be tried as someone else. A third, `setup-user@sandbox.invalid`, has only a password, so MFA setup can be tried. Nothing here changes hosted.

GitHub runs every sandbox flow on each pull request too, in development and production mode, on its own Linux machines ([ADR 0018](docs/adr/0018-browser-flows-run-on-github.md)). The flow files are split into shards, listed in `sandbox/shards.ts` with the number of tests each file has. A new flow file, or a test added or removed, needs its line there, or the check fails. To run one shard against a sandbox that's already serving, use `npm run sandbox:shard -- accounts development`, with `production` once `npm run sandbox:prod -- --reports` serves the build. When a flow fails on GitHub, the run keeps its screenshots for 3 days. Like the repo, they're public, and they show only made-up rows.

`sandbox:code` takes `owner`, `second-user`, `us-only-owner` or `new-owner`. It reads the key file that this worktree's last seed or flows run wrote, so run it from the worktree that seeded last: a seed from another worktree makes new keys, and the old file then gives a wrong code.

The sandbox never has a Sentry key, so a crash in it is reported nowhere, even if your shell has a key set. To see what a report holds, build with a made-up key whose address is a collector on this machine, on port 3101:

```bash
npm run sandbox:prod -- --reports                                  # in one terminal, from a running sandbox
npm run sandbox:flows -- --prod --reports errorReports.spec.ts     # in another
```

What the collector got is at `http://127.0.0.1:3101/reports` until the server stops.

Odd states come on request, and the normal seed never has them:

```bash
npm run sandbox:weird -- leap-day zero-rate      # writes statements to sandbox/.weird to import by hand
npm run sandbox:weird -- missing-rate            # reseeds, then changes stored rows the import can't
```

Statements: `semicolon-purpose`, `leap-day`, `long-transfer-number`, `zero-rate`, `decomposed-unicode`, `empty-month`, `rows-today`. Stored rows: `missing-rate`, `half-failed-move`. `SANDBOX_WEIRD_DIR` changes where statements go.

For the import flows: `seeded` writes the seed's own statements, which import as all skipped, and `fresh` writes new rows from last month, which import as new without asking the rates service.

### Launch check

Agents attack the whole app in the sandbox: features, bugs, security and performance. A second agent then has to reproduce each finding. It runs only when the owner asks Claude for it, one agent at a time, and it takes the sandbox for hours. From a clean worktree with the sandbox up (`npm run sandbox:up`) and no app server running:

1. Run `npm run sandbox:guard`. It prints one line if this is the sandbox, its port is free, everything is committed, and no probe file (`launch-probe-*`) is left from an earlier run. It refuses otherwise.
2. Start a new session of Claude in this worktree, and ask it to run the `launch-check` workflow with that line. The agents start in the session's folder, and stop if it's another one. A session that was open before can still hold an older version of the workflow. To run some of it only, name the parts, such as security. Ask for a dry run to try a small piece of each.

The run stops early if a guard refuses, or if any row looks real. A part that stopped, or that couldn't do all its work, is reported as not finished, with the reason, never as a pass. If Claude isn't allowed to delete a probe file, the report lists it for you to delete before the next run. Claude writes the report outside this repo. Findings never go in an issue, a pull request or a commit.

## Backups

Back Up on Settings downloads one zip. `npm run restore` loads it into a new, empty Supabase project. The steps are in [docs/restore.md](docs/restore.md). A backup holds real bank text, so it never goes in this repo, in a folder Claude works in, or in an issue or a pull request.

History
- January 20th, 2026 => 0.1: first working version

## License

MIT. See [LICENSE](LICENSE).