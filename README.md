# Budget Builder

Budget Builder is a budget for joint money held at two banks, in two countries and two currencies. It answers one question: How does this month's spending compare with the plan?

Part of the money is in dollars at Chase, a US bank. The rest is in euros at Commerzbank, a German one. Each bank shows only its own accounts, and a credit card payment or a move between accounts looks like spending. Budget Builder reads both banks' statements, separates real spending from money that only moved, and compares it with a US budget, a Germany budget and a Combined view in dollars.

- **Past months don't change when rates move.** Each euro transaction keeps the exchange rate it got at import.
- **A change in spending is explained.** The Combined view shows how much came from spending more or less, and how much from the euro's rate.
- **Unclear transactions wait for a decision.** They stay out of the budget until the owner, the app's only user, decides. A suggestion never applies itself.
- **Full IBANs and card numbers aren't stored.** An IBAN is a European account number. Both are removed from the bank's text during import, and the owner's own accounts are identified by their last four digits.

<!-- Demo link: when the demo is live, replace this whole line with: **[Try the demo](https://DEMO-ADDRESS)**, which runs on made-up rows. -->

![The Overview in the US view, on sample data: the month's budget, spending and what remains, then income, savings and the start of a 12-month trend](docs/images/overview.png)

Every row in the picture is made up. The app is built with Next.js, React, TypeScript, Tailwind CSS and Supabase, which provides the Postgres database and the login.

## How it works

The owner downloads a statement from each bank and imports it. A row is sorted on the way in if a saved rule, a matching transfer, an earlier choice for the same merchant or the bank's own type decides it. The rest go to the Review inbox.

```mermaid
flowchart TD
    statement["Statement<br/>a CSV file from the bank"]
    adapter["Adapter<br/>reads one bank's format"]
    clean["Clean<br/>removes IBANs and card numbers, locks the exchange rate"]
    categorize["Categorize<br/>gives each row a type and a category"]
    review["Review inbox<br/>the owner decides"]
    budget["Budget<br/>spending against the plan"]
    overview["Overview<br/>US, Germany and Combined"]

    statement --> adapter
    adapter --> clean
    clean --> categorize
    categorize -->|decided| budget
    categorize -->|unclear| review
    review --> budget
    budget --> overview
```

The two banks' files have little in common. Chase writes US dates and decimal points. Commerzbank writes the day first, uses decimal commas and has different columns. So each format has its own adapter, and a file that no adapter recognizes is refused.

The code is grouped by what it does for the budget, such as `import`, `categorize` and `review`, not by technical type. An arrow means "imports from":

```mermaid
flowchart TD
    app["app<br/>thin routes"]
    features["features<br/>business logic and screens, by domain"]
    components["components<br/>shared interface parts"]
    hooks["hooks<br/>shared React hooks"]
    lib["lib<br/>money, database reads and other utilities"]

    app --> features
    app --> components
    app --> hooks
    features --> components
    features --> hooks
    features --> lib
    components --> hooks
    components --> lib
    hooks --> lib
    components -.->|exceptions| features
    lib -.->|types only| features
```

The public demo in `demo/` is a second, small set of routes on the same features. It isn't online yet.

The dotted arrows point the wrong way: A few shared parts still use a feature. Features also import each other. No automated check limits these imports yet, and [issue 101](https://github.com/jonleach10/budget-builder/issues/101) covers adding one.

The [product definition](docs/product.md) says what the first version does and how every kind of row is counted. Two parts of Settings aren't built yet: Delete All Data and the dates of the last backup.

## Decisions

Decisions that are hard to reverse have a short record with the reason, and many say what was rejected. With two minutes, read these four:

- **[Lock the exchange rate on each row](docs/adr/0001-money-in-minor-units-rates-locked-on-the-row.md).** Money is whole cents plus a currency, never a floating-point number, and a row's rate can't be updated.
- **[Throw away the bank's raw text](docs/adr/0003-discard-raw-bank-text-keep-a-fingerprint.md).** Only cleaned fields and a one-way fingerprint are kept. That protects the data, and it means the cleaning can't change once rows are stored.
- **[Build error reports from an allowlist](docs/adr/0015-errors-go-to-sentry-from-an-allowlist.md).** A crash report is rebuilt from a short list of safe fields, because a list of things to remove misses what nobody thought of.
- **[Count a browser test that didn't run as a failure](docs/adr/0018-browser-flows-run-on-github.md).** Playwright passes a skipped test, so each run on GitHub is checked against a list of the tests that should have run.

The rest, by topic:

| Topic | Decision |
| --- | --- |
| Budget | [Two country budgets share one set of categories](docs/adr/0002-two-country-budgets-shared-categories.md), and a row follows its account's country. |
| Budget | [US Only hides Germany and never deletes it](docs/adr/0011-us-only-hides-germany-never-deletes.md), so switching back shows everything again. |
| Budget | [Money paid back is linked to its payment](docs/adr/0019-money-paid-back-is-linked-to-its-payment.md), so a friend's half of a dinner comes off the dinner. |
| Budget | [A split row keeps its parts in a table of their own](docs/adr/0020-a-split-row-keeps-its-parts-in-a-table.md), and the parts always add up to the bank's amount. |
| Budget | [A trip is a label on rows](docs/adr/0021-a-trip-is-a-label-on-rows.md), so a row can't count in two trips and no budget changes. |
| Budget | [Savings balances the owner enters have their own table](docs/adr/0022-entered-savings-balances-have-their-own-table.md), so no total counts one as money that moved. |
| Budget | [Recurring charges are worked out on each load](docs/adr/0024-recurring-charges-are-worked-out-never-stored.md) and never stored, so the page is right after any edit. |
| Import | [One adapter for each bank format](docs/adr/0004-statements-only-one-adapter-per-format.md), and an upload is stored whole or not at all. |
| Import | [Euro and dollar rows never pair as a transfer](docs/adr/0005-eur-and-usd-rows-never-pair-as-transfers.md), because a check found no real pair to match. |
| Import | [Rows with a removed number only get a suggestion](docs/adr/0010-redacted-merchant-key.md), because that number may have told two payees apart. |
| Privacy | [One owner, with MFA and row-level security](docs/adr/0006-one-owner-supabase-mfa-row-level-security.md), so a stolen password alone can't reach the data through the API. |
| Privacy | [No transaction data goes to AI services or analytics](docs/adr/0007-no-transaction-data-to-ai-or-analytics.md), and tests use made-up rows. |
| Data | [The owner takes backups from Settings](docs/adr/0014-the-owner-takes-backups-from-settings.md), and everything is read twice to catch an edit made in between. |
| Data | [A restore only adds rows, to an empty project](docs/adr/0017-a-restore-only-adds-to-an-empty-project.md), so it can't change a row that's already stored. |
| Data | [Delete All Data will keep what the next import needs](docs/adr/0023-delete-all-data-keeps-what-an-import-needs.md), such as accounts and categories. Its database function runs as one step, and its button isn't built yet. |
| Code | [Features by domain, with thin routes](docs/adr/0008-domain-features-thin-routes.md), so business logic can be tested without a page. |
| Code | [The demo runs the app's own code on made-up rows in the browser](docs/adr/0025-the-demo-runs-the-real-code-on-tables-in-the-browser.md), so the two can't drift apart, and no database or login is behind it. |
| Code | [Structure checks run inside the required check](docs/adr/0012-ci-gates-run-in-the-required-job.md), so a break blocks the merge. |
| Code | [Size limits are lint rules](docs/adr/0013-size-limits-in-lint-with-recorded-offenders.md), and older breaks are on a list that only shrinks. |
| Process | [AI agents run only in the owner's local sessions](docs/adr/0009-how-ai-agents-work-on-this-repo.md), with no bot, workflow or token on GitHub. |
| Process | [Only `main` will deploy to Vercel](docs/adr/0016-hosted-on-vercel-main-only.md), with no preview sites. The app isn't online yet. |

The [glossary](GLOSSARY.md) defines each term the screens use and gives its name in the code.

## How it's built

AI agents write most of this code, under rules the owner sets:

- **The owner decides what merges.** An agent can open a pull request but never approve one. It merges only on the owner's word, which can be a label the owner put on the ticket before the work began.
- **Changes that are hard to undo need the owner's go first.** They include database migrations, access policies, login and deleting data.
- **Claims need proof.** A pull request shows its test results, and one that changes a screen shows a picture of it. When the owner has approved a ticket in advance, an agent merges its pull request only after every check passes, a review has run and every finding it verified is fixed. A finding the agent wants to decline waits for the owner.
- **Agents build and test with made-up rows.** They look at screens only in a local copy of the app that holds no real data. One optional test runs the file parsers on real statements on the owner's computer, and it reports only counts. No GitHub workflow uses a secret.

[CLAUDE.md](CLAUDE.md) has the full rules.

Every pull request goes through these checks:

- **Unit tests** cover the domain logic, such as money, exchange rates, rules and transfers.
- **Access tests** run the real migrations on a Postgres database. They try each table while logged out, as another user, with a password but no MFA code, and as the owner. A table without these tests fails the run.
- **Browser flows** use the real app in WebKit, the engine behind Safari, in development and production mode. They automate part of the [flow list](sandbox/flows/flow-list.md), which describes the app's user flows step by step.
- **Type and structure checks** fail on type errors, new dead code, and new functions or files that are too long.
- **A secret scan** reads the whole git history.

For speed, a [benchmark](bench/README.md) times most of the app's pages before and after a performance change, on the same machine. It adds a delay to each database call, because a local database hides the cost of slow round trips.

## Development

Use the Node.js version in `.nvmrc`, then install the packages:

```bash
npm ci
```

### Run it on made-up rows

The sandbox runs the whole app on your machine with its own database, and needs no account or key. On a Mac with [Homebrew](https://brew.sh), install what it needs once:

```bash
brew install colima docker
npx playwright install webkit
```

Then start it from a folder with no `.env.local`. It keeps running, so use a second terminal for the other commands:

```bash
npm run sandbox:start           # starts everything, on http://127.0.0.1:3100
npm run sandbox:code -- owner   # copies a login code for the made-up owner
npm run sandbox:flows           # resets the rows and runs the browser flows
npm run sandbox:down            # stops it and frees its memory
```

The made-up owner's email and password are in [sandbox/users.ts](sandbox/users.ts). [The sandbox guide](docs/sandbox.md) covers screenshots, production mode, unusual data and the launch check, where agents attack the app and a second agent has to reproduce each finding.

### Run it on your own Supabase project

Set up the project first, with [step 6 of the deploy steps](docs/deploy-steps.md#6-only-for-an-empty-supabase-project): It closes signups, creates the tables and adds your login. Then copy `.env.example` to `.env.local`, fill in the two Supabase values and leave the Sentry ones empty. `npm run dev` starts the app. The same page covers putting it online.

### Check a change

```bash
npm run lint
npm run typecheck
npm run test
npm run gates   # lint again, then the dead-code check
```

### Backups

Back Up on Settings downloads one zip, and `npm run restore` loads it into a new, empty Supabase project. The [restore steps](docs/restore.md) explain how. A backup holds real bank text, so never put one in this repo, an issue or a pull request.

## License

MIT. See [LICENSE](LICENSE).
