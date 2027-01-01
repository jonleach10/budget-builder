# Budget Builder

A budget for joint money held at two banks, in two countries and two currencies.

## The problem

Joint money sits in Chase accounts in the US and Commerzbank accounts in Germany. Each bank shows only its own accounts, in its own format and currency. Moves between our own accounts and credit card payments also look like spending until something tells them apart. So there's no single answer to what we spent this month against what we planned.

## Who it's for

One owner, who is the only login. There's no signup and no shared access.

It's also a portfolio project. The code is public, and a demo on fake data will let anyone try it without touching real data. When the two conflict, daily use wins.

## What it does

- **Import.** The owner exports CSV files from each bank, about weekly, and imports them on a laptop. Overlapping date ranges are fine, because rows already seen are skipped. A file that can't be read stores nothing.
- **Sort.** Each row gets a type: spending, income, transfer, saved, personal or reimbursement. Only spending counts against a budget.
- **Categorize.** A row's category comes from the first match: the owner's own choice, a saved rule, a past category for that merchant, then the bank's type. Bank categories only feed suggestions.
- **Review.** Rows with no answer wait in the Review inbox, grouped by merchant, largest group first. They stay out of category totals until the owner decides. A suggestion never applies itself.
- **Budget.** Each category has a fixed monthly amount, set per country, with no rollover. A new month copies the nearest budgeted month.
- **Trips.** A trip adds up Spending rows across months, accounts and both budgets, in USD, under its own trip categories. Each trip category can have a planned amount. The rows still count in their monthly budgets.
- **Report.** Overview shows the US, Germany and Combined views with a 12-month trend of income, spending, savings and brokerage, and what the joint savings accounts held at the end of the month. The owner checks these on a phone.
- **See what repeats.** Recurring lists the merchants that charge every month or every year, what each costs in a year, and when the next charge is expected. It flags a price that changed and a charge that didn't come. It's worked out from the rows each time, so there's nothing to set up and nothing is stored.
- **Back up.** One button on Settings downloads a single file holding a readable CSV for every table and an exact copy for restoring. A backup that would leave rows out fails instead. Settings shows when a backup was last tried and when one last worked.
- **Delete.** Delete All Data clears transactions, trips, savings balances, rules, budget amounts and FX rates, all of it or none of it, after the owner types `DELETE` and enters a fresh MFA code. Accounts, categories, settings and the login stay, so the owner can import again straight away.
- **Restore.** A script in the repo loads a backup into a new Supabase project. It refuses a project that already holds rows.

Screens: Overview, Budget, Trips, Accounts, Recurring, Transactions, Review Inbox, Import, Rules and Settings.

## How money is counted

- There's a USD budget for the US accounts, a EUR budget for the German accounts, and a combined view in USD.
- EUR converts to USD at the saved European Central Bank rate for the posting date, or the previous business day. The rate stays with the row, so past months never change.
- EUR budget amounts convert at the first-of-month rate.
- Combined says how much Spent changed since last month, and splits it into US spending, Germany spending at last month's average rate, and what the euro rate did. The average weighs each German row's saved rate by its size. Euro purchases on a Chase card count as US spending.
- A foreign purchase keeps the amount charged, with the original amount shown under it.
- Moves between our own accounts are transfers. Every card payment is excluded.
- Personal purchases sit in one bucket and don't count against the budget.
- Savings and brokerage contributions show as money saved.
- The savings balance is the bank's own figure, from Chase's running balance at the end of the newest day with rows, and it carries that day's date. Commerzbank gives no balance, so a German savings account's is worked out from one entered for a day, and the rows before or after it. Settings shows each account's balance and which of the two it comes from, and it's where balances are entered, corrected and deleted. A balance that changed since the page loaded isn't replaced or deleted unseen, unless two changes come at the very same moment. An entered balance is the one at the end of its day, so one entered for today is off by whatever still moves that day, until it's corrected.
- Combined converts a German savings balance at the newest saved rate on or before its date.
- Money saved is the rows typed Saved, such as money into brokerage, plus the month's net change in the savings accounts. A move from checking to savings counts once, because its checking side is a transfer. If that side is typed Saved, by hand or by a rule, the move counts twice until it's typed Transfer. If only its savings side is typed Saved, it doesn't count at all, because it looks like money back from brokerage.
- The trend's savings line shows month-end balances from the first month where every savings account in the view has one. After its last known balance an account counts at that, and a note gives the day up to which every account's is known. Without a balance for the current month, it shows the change since the 12 months started, or since the month of the accounts' first row when that's later, and a note says from when and why. Months before that row show no figure. The brokerage line is the money moved in, not its market value.
- A missing Commerzbank statement can't be detected, so a balance worked out across it is off by the missing rows until a newer one is entered. The same goes for days that aren't imported yet: a balance entered after the newest row is worked back as if nothing moved in between, until the next import.
- Income is tracked and shown with net saved, but not budgeted.
- Refunds reduce their category in the month they post.
- A reimbursement is money another person pays back. The part linked to a payment comes off that payment, in the payment's month. The part not linked counts as income in the month it posts.
- A charge can be split into parts, each with its own category or Personal. The parts count in its place, in its month, and it stays one row with the amount the bank charged. What was on the shop's earlier bills is suggested, and never saved by itself.
- A trip counts each of its rows at the USD amount saved with it, less what was paid back. A part of a split charge can be in a trip on its own. Deleting a trip keeps its rows.
- A recurring charge is what the bank took, whole, even if the row was split, is in a trip or was partly paid back. Personal charges count too, so the yearly total isn't a budget figure.
- Months are calendar months by posting date. Pending rows are ignored.

The budget covers joint money only. Personal accounts are never imported, so income shows only what reaches joint money.

## What it keeps

- Only cleaned fields: date, amount, merchant or recipient, payment purpose, original amount and rate, and a one-way fingerprint for each row.
- CSV files and raw bank text are discarded after parsing, and full IBANs are removed.
- Bank date and amount can't be edited, and a re-import never overwrites an edit.
- Every table has row-level security, and sign-in needs MFA.
- No transaction data goes to AI services or analytics.
- The database makes no automatic backups. Backups are the owner's own files, kept on their Mac and never in the repo. Deleting data in the app doesn't touch them.

## The first version

It's done when:

- A full month from every joint account imports.
- Every transaction is categorized.
- Budget against actual shows in one currency.
- A fake-data demo is available.

Not in the first version: AI, alerts, dismissing or renaming a recurring charge, manual cash entries, shared access, savings goals, debt or investment tracking, moving a purchase between country budgets, scheduled backups, and restoring inside the app.

CSV is the only import for now, with room for a sync source later.
