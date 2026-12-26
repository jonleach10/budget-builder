# The browser flows run on GitHub's machines, behind the required check

Decided: 2026-12-24

The sandbox's browser flows ran only on the owner's Mac, which is short of memory: a busy Mac failed flows on time alone, and one lane at a time could run them. The repo is public, so GitHub's machines cost nothing. So every pull request runs every flow there, in development and production mode.

Six jobs run at once: three shards, each in both modes. Each starts its own sandbox. A shard is a list of whole flow files in [shards.ts](../../sandbox/shards.ts), because the tests in one file build on each other. No file needs another to have run first.

**A flow that didn't run counts as failed.** Playwright passes when a test skips itself, or when a file is missing. So each shard's report is checked against the list, which says how many tests every file has. A missing file, a test count that differs, a pass on a second try, and a test that skips without being listed as one that may all fail the job. Production mode is served with a made-up report key, so the flows that read crash reports run too, and every flow runs in at least one mode. A test fails when a flow file is in no shard. There are no retries.

**The ruleset doesn't change.** It requires one check by name, `Lint, typecheck, test, build`. That name now belongs to a last job that waits for the others and passes only if all of them passed. It runs even when they fail, because GitHub counts a skipped check as passed.

**Anyone can open a pull request, and its code runs there.** So the jobs have no secrets and a token that can only read. Actions are pinned to a commit, the browser, the Supabase tool and the sandbox's images to a checksum. Two things have no checksum of ours: Ubuntu's own packages, which its package tool checks, and the six small libraries that come with the Supabase tool. Those are version ranges, so a run takes the newest match. npm checks that each download is what its registry lists, not that anyone reviewed that version. A failed run keeps its screenshots and Playwright's report for 3 days. They're public, and hold only made-up rows.

**Considered options:** Playwright's own `--shard` splits files by count and says nothing about a skipped test, so a list was chosen. New required checks in the ruleset were rejected, because every split or rename would then need the owner to change a repo setting. A Mac on GitHub would match the owner's browser more closely, but colima needs a virtual machine inside GitHub's own, which GitHub doesn't officially support. Caching the browser and the images was left out until a real run shows that fetching them is slow. The cost of the choice is that the flows run in WebKit on Linux, not Safari, so the owner's Safari check stays. A required check also takes longer, and an update to Playwright or to the Supabase tool needs its checksums updated by hand.
