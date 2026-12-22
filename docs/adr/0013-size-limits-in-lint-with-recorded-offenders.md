# Size limits live in lint, and today's offenders are recorded

Decided: 2026-12-16

Long, deep or tangled code is hard to review, and agents write most of it. So lint fails when a function runs past 80 lines, nests blocks more than 3 deep, takes more than 4 parameters or scores over 15 on cognitive complexity (from `eslint-plugin-sonarjs`), and when a file runs past 500 lines. Blank lines and comments don't count. The limits were set from the code after the Review inbox and Transactions screens landed: 20 of about 1,500 functions run past 80 lines, 5 score over 15, 6 take 5 or 6 parameters, and nothing nests deeper than 3. The rules sit in [eslint.config.mjs](../../eslint.config.mjs), so they run in the existing lint step and in `npm run gates` (see [ADR 0012](0012-ci-gates-run-in-the-required-job.md)) with no new CI step.

The function limits are off for tests and their fixtures, where a long list of cases is the point. The file cap still applies to them. The UI kit and the migrations are exempt from every size rule. A file may pass the cap with a disable comment that says why it's one module, and the ESLint comments plugin fails any disable comment with no reason or no rule named, so every exemption explains itself in the diff.

The 49 breaks already in the code are recorded in `eslint-suppressions.json` with ESLint's bulk suppressions, so only new breaks fail. ESLint fails when an entry no longer matches anything, so the record only shrinks, and `npx eslint . --prune-suppressions` drops an entry once its code is fixed.

**Considered options:** recording each break with a disable comment in the code would give it a reason in place, but would scatter 49 comments that nobody chose and look like approved exemptions. Bulk suppressions keep them in one file the next refactor can work down. The cost is that the record counts breaks per file and rule, not per function: in a file recorded with one long function, fixing that function and adding another long one in the same change still passes. Turning the file cap off for tests too was rejected: only the function limits get in the way of a long list of cases.
