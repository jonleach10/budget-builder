# Budget Builder

## Commands

- `npm run dev` starts the dev server
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run gates` runs the structure checks CI requires: lint with its size limits, then knip's dead-code check. When you remove an export recorded in `.knip-suppressions.json`, run `npx knip --prune-suppressions` to drop its entry. When you fix a size break recorded in `eslint-suppressions.json`, run `npx eslint . --prune-suppressions`.

The local sandbox runs the app on local Supabase with synthetic rows. Run it from a worktree with no `.env.local`:

- `npm run sandbox:start` starts everything from cold, and stays running
- `npm run sandbox:flows [-- --prod]` resets the rows and runs the browser checks
- `npm run sandbox:shot -- <path> [--phone] [--full] [--prod]` saves a screenshot
- `npm run sandbox:code -- <user>` copies a seeded user's current sign-in code, for signing in by hand. The users are `owner`, `second-user`, `us-only-owner` and `new-owner`. It reads the key file this worktree's last seed or flows run wrote.
- `npm run sandbox:prod` builds the app and serves it in production mode, and stays running. Run it from a running sandbox with the dev server stopped, and add `--prod` to flows and shots to use it. Development mode is the default.
- `npm run sandbox:down` stops it, production mode included, and frees its memory

GitHub runs every sandbox flow on each pull request, in development and production mode, behind the required check. Before a PR, run the flow files you changed on the Mac. The full runs are GitHub's.

## Product

A budget for joint money across Chase accounts in the US and Commerzbank accounts in Germany. It has a USD budget, a EUR budget and a combined USD view. One user. CSV import only.

## Structure

- `app/` holds thin routes.
- `features/` holds logic by domain: `import`, `categorize`, `budget`, `fx`, `auth`.
- `components/ui/` holds shadcn components.
- `lib/` holds shared utilities.
- `supabase/migrations/` holds schema and row-level security.

## Rules

- Money is integer minor units plus a currency, never floats.
- Business logic never lives in routes or components.
- Every new table has row-level security, with policies tested.
- Never commit, log or send to analytics any real statement data, account numbers or transaction text. Test fixtures are synthetic.
- No transaction data goes to AI services. Claude views screens only through the local sandbox, never the app on port 3000 or anything showing real rows.
- UI work follows the project's `midnight-glass` skill, and interface text follows the `voice` skill.
- When a size limit trips, split by responsibility, not line count. Don't export a helper only to move it to another file. Consider making the module a folder with private files. Use the deep-module vocabulary in the `codebase-design` skill: keep each module's interface small and its depth behind it. A file may pass the 500-line cap only with `/* eslint-disable max-lines -- <reason> */`, where the reason says why it's one module, such as naming its interface.

## One-way doors

These are hard or impossible to undo. Each needs the owner's go on the plan before building, runs in the main session rather than a background agent, and gets a block in the PR's Doors section.

- Schema migrations and anything run against the hosted database.
- Row-level security policies.
- Auth: sign-in, session checks, signup settings and MFA.
- Deleting stored data, or changing what's kept.
- The fingerprint format or text cleaning, once rows are stored, because raw bank text is discarded after parsing.
- Anything pushed to this public repo that can't be taken back, such as secrets or real data.
- Repo rules and hosting settings.

## Review criteria

The rules above, plus:

- Tests cover new domain logic.
- No secrets.
- No `any` without a reason.
- The change matches its issue's acceptance criteria.
- A change that touches a one-way door has a block in the Doors section: what changes, the code to read, the tests that pin it, why it's safe and how to undo it.
- The PR's At a glance, Differs from the spec and Calls the spec left open sections are complete. A difference or a decision the issue left open never appears only in the folded sections.
- A UI-facing PR has a sandbox screenshot in its Proof section that shows the change itself.
- A PR that adds a screen, a route or a new way through a screen adds its flows to `sandbox/flows/flow-list.md`. A PR that changes what a flow does or shows updates that flow.
- A PR that adds a screen gives it a line in `sandbox/flows/screenList.ts`, and the flows pass the accessibility check. A new fault is fixed, never added to `sandbox/flows/knownFindings.ts`.
- A PR that adds a flow file, or adds or removes a test in one, updates `sandbox/shards.ts`.
- A PR that adds a domain term, or settles a decision that's hard to reverse, surprising and a real trade-off, updates `GLOSSARY.md` or `docs/adr/` in the same PR.

## PR policy

Claude works in local sessions only. No Claude workflow, token or bot runs on GitHub, and GitHub Actions holds no secrets. Claude may open PRs from a local session. Claude never approves a PR, and merges one only on the owner's word: the owner names it, runs the `merit` skill on it, gives a session a merge rule that covers it, or its ticket carries `ready-for-agent`.

The owner puts `ready-for-agent` on a ticket, or tells a session to for that ticket. No agent adds it by itself. The label is the owner's word to build the ticket and to merge its PR. It covers its own ticket only: a follow-up needs its own. The main session, never a lane agent, merges the PR into `main` when all of these hold:

- lint, typecheck, tests, build and gates pass, and CI is green on the head commit
- the sandbox flows pass in development and production mode, with a flow that drives the new code. A change the browser can't reach merges on its tests, and its PR says so
- `pr-review` ran on it, every verified finding is fixed, and it meets the review criteria
- it passes the `merit` skill's questions
- nothing in it waits for the owner

It merges one PR at a time, waits for `main`'s CI after each, and reverts its own merge, through a PR, if that turns `main` red. Merging on the label holds until the app is hosted. From then on a merge to `main` ships to production, so the owner decides again.

These always wait for the owner, whatever label the ticket carries: a one-way door that the next paragraph doesn't clear, a declined finding, a new screen whose mockup the owner hasn't approved, a change to `CLAUDE.md`, `.github/`, `.claude/`, `docs/agents/` or a settings file, and an open call that would be hard to undo, changes what the ticket is for, or changes how the owner does a main task. The main session settles any other open call, takes the recommendation when no written source answers it, and gives the reason in the PR.

While the app is in Build or an earlier stage and isn't hosted, a one-way door may merge without the owner reading it first, when the owner gave its plan a go and the `merit` skill's door triage finds high confidence on every line. Anything run against the hosted database, and the repo rules and settings listed above, still wait for the owner.

PRs follow `.github/pull_request_template.md`. Claude opens a PR only with proof of testing to put in its Testing done section.

A PR is UI-facing if it touches `app/`, `components/` or a `.tsx` file. Its Proof section needs a screenshot that proves the code changed: the changed screen, in the state the change affects, at the PR's head commit. Take it with `sandbox:shot`, or from a sandbox flow if the change only shows after a click. Screenshots hold synthetic rows only. Attach them with `--attach` on `gh pr create` or `gh pr edit`, which needs `gh` 2.99.0 or later. Older tickets call Proof the Demo section.

Commits have no `Co-Authored-By` lines. PR descriptions have no "Generated with Claude Code" line or session link.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
