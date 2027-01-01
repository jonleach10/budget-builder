# Budget Builder

A budget for one owner's joint money, held in Chase accounts in the US and Commerzbank accounts in Germany. Bank statements come in, every row gets a type and, if it's spending, a category, and the months are compared against a US budget, a Germany budget and a Combined view in USD.

Each term is the word the screens show. Where the code or the database uses another name, it's under "In code". Nothing is renamed to match this file.

## Rows

**Transaction type**:
What a row is: Spending, Income, Transfer, Saved, Personal, Reimbursement or Split. Only Spending counts against a budget, and only Spending holds a category. A rule or a group accept can give any of them but the last two. Only Edit Row and Choose Payment give Reimbursement, to money in. No screen gives Split yet, and the Type filter doesn't list it: it finds a split row by its parts' types.
_Avoid_: kind, class
_In code_: `type` in the database and `TransactionType`, with the values `spending`, `income`, `transfer`, `saved`, `personal`, `reimbursement` and `split`. `TYPE_OPTIONS` lists all but `split`, `TYPE_LABELS` names all seven, and `RULE_TYPE_OPTIONS` and `EDIT_TYPE_OPTIONS` are the ones a rule and a plain edit can give. `set_reimbursement` gives the sixth, and `set_split` the seventh.

**Personal**:
The transaction type for a personal purchase made from joint money. Personal rows sit in one bucket and never count against a budget.
_Avoid_: Personal allowance, which is a category

**Personal allowance**:
A Spending category, used for rows such as a transfer to a personal account. It counts against the budget like any other category.
_Avoid_: Personal, which is a transaction type

**Label**:
The owner's own text for a row. It takes the bank text's place as the row's name, with the bank text still shown under it, and it changes no figure, rule or fingerprint.
_Avoid_: note, title, memo
_In code_: `label` in the edit form, `note` in the database, and `title` in the screen model (`rowTitle`).

**Hidden**:
A row the owner took out of every total. It never needs review, and Transactions shows it only with Show Hidden.
_Avoid_: deleted, excluded
_In code_: `hidden`.

**Posted date**:
The date the bank booked a row. It decides the row's month and its locked rate, and it's the date the screens show.
_Avoid_: booking date, transaction date
_In code_: `posted_on`, `postedOn`.

**Purchase date**:
The date of the purchase itself, when the statement gives one. It's kept with the row but decides nothing.
_Avoid_: transaction date
_In code_: `purchased_on`, `purchasedOn`.

**Month**:
A calendar month, by posted date. Budgets are set per month, with no rollover.
_In code_: `YYYY-MM` text, such as the `month` column of `budget_amounts`.

## Accounts

**Account**:
A bank account the owner imports from: a Chase checking, savings or card account, or a Commerzbank account. Each has one currency and belongs to one country, and the screens name it with its last four digits, such as "Ending 2222".
The owner adds each account in the app, on Accounts or on first run at `/setup/accounts`, by choosing its type and giving a name and the last four digits. The type sets the statement format, currency and country; US-only offers the Chase types alone. Import matches a file to an account by format and last four digits, so no two accounts share both, and only the name can change once it's added. Accounts can't be deleted in the app.
_Avoid_: card (for an account in general), wallet
_In code_: the `accounts` table, `AccountRecord`, and `account_id` on each row.

**Account type**:
The kind of account the owner chooses when adding one: Chase Checking, Chase Savings, Chase Credit Card, Commerzbank Girokonto or Commerzbank Savings. It fixes the account's statement format, currency, country and whether it's savings.
_Avoid_: account kind (on screens), format (for the type as a whole)
_In code_: `AccountKind`, `kindDetails` and `kindsFor` in `features/accounts/accountKinds.ts`.

**Account page**:
The screen that shows one account's Spending by category over a period, in the account's own currency with no conversion. Its title is Accounts, matching the sidebar, and a picker at the top chooses the account.
_Avoid_: Accounts page, account view
_In code_: `/accounts`, `features/accounts/`, `buildAccountScreen`.

**Period**:
The continuous run of months the Account page covers, from a From month to a To month. The shortcuts are This Month, the month in progress; Last 3 Months and Last 12 Months, which end at the last full month so a partial month never drags them down; and All Months, from the account's first month with rows to its last. Last 3 Months is the default.
_Avoid_: date range, timeframe
_In code_: `PeriodChoice`, `MonthRange`, and `from`, `to` and `period=all` in the address.

**Change**:
How a category's Spending in the period compares with the same number of months before it, as a percentage. "New" means it had no Spending then. All Months has nothing before it, so it has no Change.
_Avoid_: delta, trend (the trend is the monthly chart)
_In code_: `change` on `CategoryLine`, `comparisonRange`.

**Slice**:
A category's part of the Account page's donut. Only a category with Spending above $0 in the period gets one; a category at $0 or below, because its Spending stopped or refunds outweighed it, is listed muted under the slices with no slice. A slice's colour comes from its place in the list, not from its category, so the same category can change colour between periods. The figure in the middle is the sum of the slices.
_Avoid_: segment, wedge
_In code_: `layoutDonut`, `SliceColor`, `swatch` on `CategoryLine`.

**Share**:
A category's Spending as a part of the sum of the slices, worked out in minor units and rounded only for display, so the shown shares may not add up to exactly 100%. The Total row says 100% whenever the Total is above $0.
_Avoid_: percentage (Change is a percentage too)
_In code_: `share` on `CategoryLine`.

**Other**:
The donut's last slice when the period has more than 7 categories with Spending: the top 6 get a slice each and the rest are grouped into Other, which the legend lists one by one under it. With 7 or fewer there's no Other. Only Other's slice is hatched.
_Avoid_: miscellaneous, the rest
_In code_: the `other` key and `members` on `CategoryLine`.

**Visits**:
One Spending row at a merchant. The Account page's Top Merchants gives each merchant's visits in the period beside its total, so a few large payments can be told from many small ones. A refund is a Spending row, so it's a visit too. A split row with a Spending part is one visit, however many parts it has.
_Avoid_: purchases, transactions
_In code_: `visits` and `visitsText` on `MerchantLine`.

**Trend**:
The Account page's Monthly Spending chart: the account's Spending in each month of the period. One month alone shows the 12 months up to it, with it highlighted. A month whose rows all need review has no figure yet, so it's a hollow point, not $0. The card is hidden when every month in it is $0.
_Avoid_: history, sparkline
_In code_: `SpendingTrend`, `buildSpendingTrend`, `trend` on `ReadyAccount`.

## Statements and import

**Statement**:
One account's rows as its bank exports them, in a format Budget Builder reads: Chase bank, Chase card or Commerzbank. The Import screen asks for them as CSV files.
_Avoid_: file, CSV (in domain text)
_In code_: `StatementSource`, `ParsedStatement`, and `StatementFormat` with the values `chase-bank`, `chase-card` and `commerzbank`.

**Adapter**:
The code for one statement format. It recognizes the format by its header row and turns its rows into cleaned rows.
_Avoid_: parser, importer
_In code_: `StatementAdapter`, in `features/import/adapters/`.

**Bank type**:
The bank's own label for what kind of row it is, shown as Bank Type. Some bank types give a row its transaction type or its category.
_In code_: `bank_type`, `bankType`.

**Bank category**:
The bank's own category for a row, shown as Bank Category. It only ever feeds a suggestion, because banks sometimes get it wrong.
_Avoid_: Category, which is the owner's
_In code_: `bank_category`, `bankCategory`.

**Fingerprint**:
A one-way hash that identifies a stored row, so the same row in an overlapping statement is skipped. It's built from the account, posted date, amount, cleaned bank text, and how many identical rows came before it in its statement.
_Avoid_: hash, row ID
_In code_: `fingerprint`, with a `v1:` prefix.

**Possible duplicate**:
A row identical to an earlier row in the same statement, flagged at import. It counts in totals until the owner hides it, and the Possible Duplicates tab lists it until it's dismissed or hidden.
_Avoid_: duplicate, which claims more than anyone knows
_In code_: `possible_duplicate`, set when `repeatIndex` is above zero.

## Categories and review

**Category**:
The budget line a Spending row counts against. Categories are shared by both country budgets. A row's category comes from the first that gives one: the owner's choice, a rule, a past category for the merchant, then the bank type.
_Avoid_: Bank category, bucket
_In code_: `category_id`, and the `categories` table.

**Suggestion**:
A category offered for a row in review, from a category the owner confirmed for the same merchant or from the bank category. It never applies itself: the row stays in review until the owner accepts it or picks another.
_Avoid_: Category, auto-category
_In code_: `suggested_category_id`, `Suggestion`. The screens show it as "Suggested:".

**Category source**:
Where a row's category came from: manual (the owner's choice, the only one that counts as confirmed), rule, past category (a category the owner confirmed for the same merchant), or bank type. No screen shows a row's source. Rules shows the sources only as shares of a month, in Sorted Automatically, where the owner's choice reads "Chosen by You".
_Avoid_: history
_In code_: `category_source`, `CategorySource`, with the values `manual`, `rule`, `history` for a past category, and `bank-type`.

**Sorted automatically**:
The share of a month's Spending rows with a category whose category came from a rule, a past category or the bank type rather than the owner's choice, with its split by those three sources. Rows in review and hidden rows aren't counted, nor are rows on German accounts with US Only, and a month with no rows to count has no share rather than 0%. Rules shows the current month and the 11 before it.
_Avoid_: auto-categorized, which is the spec's name for it, and history
_In code_: `autoShare`, `AutoShare`, `MonthShare`.

**Rule**:
An owner-made match that gives a row a transaction type or a category at import. An ID rule matches a PPD ID or an Ordering Party ID and is always tried first. A text rule matches bank text with Starts With or Contains. The first match wins, a rule with a category also makes the row Spending, and a Spending rule with no category sends the row to review.
_In code_: the `rules` table, with `match_on` values `ppdId`, `orderingPartyId`, `descriptionStartsWith` and `descriptionContains`.

**Merchant key**:
What a merchant's rows share: the PPD ID, else the Ordering Party ID, else the bank text ignoring case. Past categories, the Review inbox's merchant groups and recurring charges go by it. A merchant with two confirmed categories, or with a row that was split, is a mixed one: it has no past category and no suggestion, so its new rows wait in review unless a rule decides them. A row with no key is listed under No Merchant.
_Avoid_: merchant ID, payee
_In code_: `merchantKey`, with `ppdId:`, `orderingPartyId:` and `description:` prefixes. It's worked out from stored fields and never stored.

**Redacted merchant key**:
The merchant key a row with redacted text gets, from the text left once the [REDACTED] placeholder is removed. A category the owner confirmed under it is only a suggestion, never a category on its own, because the removed number may have told two payees apart. A row holding only the placeholder has no key.
_In code_: a merchant key starting `redacted:`, and `isRedactedKey`.

**Needs review**:
A row that isn't hidden and has no transaction type, or is Spending with no category. It stays out of the budget totals until the owner decides.
_Avoid_: uncategorized, pending
_In code_: `needsReview`. In the database, a null `type`, or a `type` of `spending` with a null `category_id`.

**Review inbox**:
The page where the owner decides rows. It has five tabs: Merchants, for rows that need review grouped by merchant key, largest group first; No Merchant, for rows with no key; Possible Transfers; Possible Duplicates; and Reimbursements, for the ones waiting for a payment.
_Avoid_: queue, triage
_In code_: `/review`, `features/review/`, `ReviewInbox`.

## Transfers

**Transfer pair**:
Two rows that are one transfer: the same amount going out of one of the owner's accounts and into another, in the same currency. Import pairs rows that share a transfer number, and a card payment with its one matching bank row. The owner confirms other matches in Possible Transfers, and changing either row's type removes the pair from both.
_Avoid_: matched transfer, linked rows, which are a reimbursement and its payments
_In code_: `transfer_pair_id`, `TransferPair`, with `moneyOut` and `moneyIn`.

**Card payment**:
A payment from a bank account to a Chase card, which appears on both statements. Unless a rule says otherwise, import makes it a Transfer: paired with its bank row when exactly one matches within five days, and a Transfer on its own when none does. When more than one bank row could match, it waits in Possible Transfers.
_Avoid_: bill payment
_In code_: a `chase-card` row whose bank type marks a payment, with the evidence `card-payment`.

## Reimbursements and trips

Every figure counts reimbursements and their links. Trips add up the same counted amounts, whatever month and country a row is in.

**Reimbursement**:
The transaction type for money another person pays back. It's linked to the payments it covers, and it has no category. A link counts while the reimbursement keeps its type, the payment is Spending, and neither is hidden. Otherwise it's kept and ignored. Edit Row lists a payment's reimbursements under Paid Back, and a reimbursement's payments under Pays Back.
_Avoid_: refund (a shop undoing its own charge, which is a Spending row), repayment
_In code_: the type value `reimbursement`, and in `features/reimbursements/`, `ReimbursementLink`, `linkCounts` and `readReimbursementLinks`. `readNamedLinks` also reads what names both rows, and `RowLinks` is what a row on Transactions says.

**Waiting reimbursement**:
A reimbursement that isn't hidden and has no link that counts, such as one with no payment chosen or one whose payment is hidden. All of it counts as Income meanwhile, and the Review inbox lists it under Reimbursements.
_Avoid_: needs review, which is a row with no type or no category
_In code_: `isWaiting`, and `waiting` on `ReviewInbox`.

**Counted amount**:
A payment's amount less what its reimbursements cover. It counts in the payment's own month, category and trip, whenever the money came back. The bank's amount never changes, and a row still shows it.
_Avoid_: net amount, adjusted amount
_In code_: `countedAmount`, with `counted` in the row's currency and `countedBase` in USD, beside the bank's `amount` and `base` on `LedgerRow`. On a reimbursement, both fields hold what's left over.

**Left over**:
The part of a reimbursement that no counting link uses. It counts as Income in the month the reimbursement posts.
_Avoid_: remainder, unlinked
_In code_: `leftOver`, `leftOverIncome`.

**Left to pay back**:
A payment's amount less what its reimbursements hold. A hidden reimbursement still holds its part, so this can be less than the counted amount. A link on a row that's no longer a reimbursement holds nothing.
_Avoid_: left over (that's the reimbursement's side), counted amount
_In code_: `roomLeft`, and `room` on `linkFor` and `shareOut`.

**Suggested payment**:
A payment offered for a reimbursement: Spending with something left to pay back, posted on the same day or up to 90 days before. The same currency comes first, then an exact match, then the newest. It's never linked until the owner chooses it.
_Avoid_: Suggestion, which is a category
_In code_: `suggestPayments`. `shareOut` works out the parts to start from once payments are chosen, by what's left to pay back on each.

**Trip**:
Spending rows the owner groups across months, accounts and both country budgets, with one total in USD. The rows still count in their months. A row is in one trip at most, chosen in Edit Row, or for several rows at once on Transactions. A split row is in none itself: each part has its own, chosen in the Split form. Deleting a trip keeps its rows, and they leave it.
_Avoid_: event, project
_In code_: `features/trips/`, with `/trips` and `/trips/[id]`. `tripLedger` gives every line in a trip, and `buildTripPage` one trip's page.

**Trip category**:
One of a trip's own groups. It belongs to that trip alone and has nothing to do with the budget's categories. Rows without one are totalled together, under No Trip Category.
_Avoid_: Category, which is the budget's
_In code_: `tripCategoryId`, `TripCategory`. A null `tripCategoryId` is a row with no trip category.

**Planned amount**:
What the owner means to spend on a trip category, in USD. The trip's plan is the sum of the ones that are set, and Left is the plan less the trip total. None isn't the same as 0.00.
_Avoid_: budget amount, which is a month's
_In code_: `planned_minor`, `plannedMinor`, `planned`.

**Trip total**:
The sum of the trip's counted amounts, in USD, for its rows and parts that are Spending, have a category and aren't hidden. Its page lists the ones that are in review or no longer Spending, and says how many aren't in the total. Rows on accounts US Only hides aren't counted.
_Avoid_: trip cost, trip budget
_In code_: `total` from `tripTotals`.

## Splits

Every figure uses a split row's parts, and so do the lists that say what was spent. The Review inbox shows such a row with the bank's amount alone. The Split form makes a split, changes it and takes it away. It opens from Edit Row, and from the row itself once its shop was split before.

**Split**:
One bank row divided into parts, such as an app store bill with four purchases. The parts have the row's sign and add up to it to the cent, and there are at least two. They count in the row's place, in its month. The bank's amount never changes, and it's still one row and one visit. A split row is decided, so it never needs review, and its own type and category can't be changed. Hiding it hides every part.
_Avoid_: itemized, divided
_In code_: the type value `split`, `checkSplit`, `partsInPlace` and `partsOfRows`, in `features/splits/`. `openSplitForm`, `changeSplitForm` and `viewSplitForm` are the form without its screen, and `saveSplit` and `removeSplit` store what it gives. `toLedger` puts the parts in the row's place for every figure, and `RowSplit` is what a row on Transactions shows.

**Part**:
One piece of a split, with its own amount, its own name if the owner gives it one, and either a category or Personal. A part in euros gets its USD amount from the row's locked amount by a running total, so the parts add up to that too.
_Avoid_: line item, child row, the part of a reimbursement that a link uses
_In code_: `SplitPart`, the `transaction_parts` table, and `partId` on a `LedgerRow` that is a part. Deleting a category counts them as `splitParts`.

**Left to split**:
The charge less its parts. Below zero, the parts are over the charge. Spreading it shares it over the parts by size, such as for tax.
_Avoid_: left over (that's a reimbursement's), remainder
_In code_: `left` from `checkSplit` and from `viewSplitForm`, `spreadLeft`.

**Due**:
Said of a purchase last seen on an earlier bill from the same shop 25 to 35 days ago, or 350 to 380 days for a yearly one. A due purchase is filled in if it was on last month's bill and on one a month before that. Otherwise it's only offered, as a yearly one always is. Three are never suggested: one that's also on a bill up to 24 days later, because this month's is there, one as large as the charge, because a split needs two parts, and a whole bill with no label, because it can hold several purchases. The same purchase means the same name, ignoring capitals and extra spaces. With no name, it means the same amount and category.
_Avoid_: recurring, expected
_In code_: `suggestParts`, with `filledIn` and `offered`. `loadShopBills` reads the bills it goes by. `choiceForName` gives the category a typed name had on any of the shop's bills, due or not.

## Recurring

The Recurring page lists the charges that come every month or every year. All of it is worked out from stored rows on each load, and none of it is stored.

**Recurring charge**:
One merchant's charges on one account that come every month or every year, by merchant key. A charge is money out that isn't hidden, a possible duplicate, or a Transfer, Saved, Income or Reimbursement row. It counts at what the bank took, so a split row is one charge, and one in a trip or partly paid back counts whole. Two with the same posted date and amount are one. Its latest charge gives its name and its category.
_Avoid_: subscription (rent and insurance are on the list too), bill
_In code_: `RecurringSeries`, `detectRecurring`, in `features/recurring/`.

**Repeats**:
Whether a recurring charge is Monthly or Yearly. Monthly takes three charges in a row, 25 to 35 days apart, and Yearly two, 350 to 380 days apart. Two charges in one month end the row, so a shop visited often is never Monthly. The exception is one late or missed payment after three in a row. The charge carries on when the late one comes up to 70 days after the last, and when the next one then follows soon after it, 50 days or more after the last usual one. With fewer than three before it, it starts over. Charges before a longer break aren't counted, so one that starts again after two missed payments is on the page from its third new charge. Any two charges about a year apart are Yearly, such as two hotel stays. One that comes every 28 days is Monthly. It counts 12 times a year, not 13, and its next expected date can be about a week late.
_Avoid_: frequency, interval
_In code_: `cadence`, with the values `monthly` and `yearly`.

**Next expected date**:
When the next charge should come. For a monthly one it's the middle day of its last three charges, about a month after the latest, and for a yearly one a year after it. A late payment, 36 to 49 days after the last, was for the day it missed, so the next is expected a month after that day.
_Avoid_: due date (Due is said of a purchase on a shop's bill)
_In code_: `nextExpected`.

**Yearly cost**:
What a recurring charge costs in a year: the latest amount times 12, or the latest amount of a yearly one. When a monthly amount varies, it's 12 times the average of up to 12 charges, with "about" before it. In Combined it comes from the USD amounts saved with the charges. The page's total adds up the charges that haven't stopped, aren't out of date and whose latest charge has a type, Personal ones included, so it isn't a budget figure.
_Avoid_: annual spend, budget
_In code_: `yearly`, `yearlyBase`, `counted`.

**Amount varies**:
Said of a monthly charge whose amount moved more than once in its last six. A move is more than 2% from the charge before. The step from its very first charge isn't one, once there are four or more, because that can be a trial month. One that moved once is a fixed price that changed.
_In code_: `varies`.

**Price change**:
A recurring charge whose latest amount is more than 2% from the one before, which was settled. A monthly one is under Needs a Look until the next charge, and a yearly one for 30 days. A yearly one keeps the words after that.
_In code_: `priceChange`.

**Missed charge**:
A recurring charge that didn't come, on an account whose rows go past the date: by more than 5 days for a monthly one, or 15 for a yearly one. When the rows don't go that far, it's Not Imported Yet instead. Hidden rows count here, because they show that the statement got there too. Only an account's newest row is looked at, so a charge in a statement that was skipped in between reads as missed.
_Avoid_: late, overdue
_In code_: the status `missed`, and `not-imported`.

**Out of date**:
A recurring charge that isn't imported yet, while another account's rows go past the day it would have stopped. Its account may have ended, such as a card that was replaced, and the same charge can be on the new one. So it's listed as Not Imported Yet, and isn't in the total. When no account's rows go that far, only an import is missing, and it stays in the total.
_In code_: `outOfDate`.

**Stopped**:
A recurring charge that's well past its date, by the account's rows: a monthly one that missed two in a row, or a yearly one 60 days after its date. It's listed last and isn't in the total. It leaves the page once too few of its charges are in the last three years or so.
_Avoid_: cancelled, which claims more than anyone knows
_In code_: the status `stopped`, `READ_DAYS`.

**Needs a Look**:
The Recurring page's first group: missed charges and price changes that are still news.
_Avoid_: Needs Review, which is a row with no type or no category
_In code_: `needsLook`.

## Budgets and money

**Country budget**:
A month's budget for one country, in its currency: US in USD for the US accounts, and Germany in EUR for the German accounts. Every row belongs to its account's country, and amounts are set per category.
_Avoid_: DE, USD budget, EUR budget
_In code_: `Country`, with `US` and `DE`; the budget views `us` and `germany`; and the `country` column of `accounts` and `budget_amounts`.

**Countries**:
Where the owner banks, chosen once at first log in and switched under Countries in Settings: US Only, or US and Germany. US Only hides every trace of Germany: the Germany budget, the Combined view, the view switcher, Commerzbank accounts and their rows, and Germany in the screens' text. A Commerzbank statement is refused at import. Nothing is deleted, so switching back shows it all again. A Chase row bought abroad still shows its original euro amount.
_Avoid_: mode, region, US mode
_In code_: `countries` on `settings`, `Countries`, with the values `us-only` and `us-and-germany`; null until the owner chooses. `currentCountries`, `shownCountries` and `withShownAccounts`.

**US Only**:
The Countries choice with the US budget alone. See Countries.
_Avoid_: US mode, single-country
_In code_: `us-only`.

**Combined view**:
The read-only view that adds both country budgets together in USD. Germany's budget amounts convert at the first-of-month rate, and each row uses its locked USD amount.
_Avoid_: total view, combined budget
_In code_: the budget view `combined`.

**Base currency**:
The currency of the Combined view and of every row's locked amount. It's USD, and Settings shows it with no way to change it.
_In code_: `base_currency`, `BASE_CURRENCY`.

**Locked rate**:
The EUR to USD rate a row gets at import, saved on the row with the USD amount it gives. It never changes, so past months never change. A USD row stores a rate of 1. The screens call it the row's saved rate.
_Avoid_: current rate, today's rate
_In code_: `base_rate`, with `base_amount_minor`.

**First-of-month rate**:
The saved ECB rate for the first day of a month, or the latest one in the seven days before it. The Combined view converts Germany's budget amounts at it.
_In code_: `findRate` for the date `${month}-01`.

**Average rate**:
The average of the locked rates on a month's German rows that count in Spent, weighted by each row's size, a refund's included. So it's between rates the rows really got, and a refund can't distort it. It comes from dollars rounded to the cent, which can move it a little in a month with under €100.00 of rows. The card then doesn't say which way the euro went. It comes from the bank's own amounts, the whole of a split row and of one that was paid back. Overview shows it to four decimals and never stores it.
_Avoid_: exchange rate, first-of-month rate
_In code_: `averageRate`, from `bank` on `MonthSpent`.

**Since Last Month**:
Overview's card that says how much Combined's Spent changed from the month before, and splits that into US spending, Germany spending at last month's average rate, and the currency effect. The parts add up to the change, to the cent. It compares whole months, so while a month isn't over it says "so far". It never changes because rates move, but it does when a row in either month is reviewed, edited, hidden or imported late. A month where no spending counts gives no figure, because it mostly isn't imported yet. When only one country has none in one of the months, the figures stand and the card says which country and month.
_Avoid_: Change, which is a percentage on the Account page
_In code_: `buildSinceLastMonth` and `SinceLastMonth`. `monthSpent` gives each month's side of it.

**Currency effect**:
What the euro rate moving since last month did to Combined's Spent: this month's euro spending at its own locked rates, less the same euros at last month's average rate. Below zero means the euro cost fewer dollars and lowered Spent. It's $0.00 when no German row counts in one of the months, and then the whole German change is spending. It covers German accounts only: a euro purchase on a Chase card is US spending, because Chase set its dollar amount.
_Avoid_: exchange gain, exchange loss
_In code_: `currencyEffect` from `splitCurrencyEffect` in `features/fx/currencyEffect.ts`.

**Net saved**:
The month's Income minus its Spending, shown on Overview. Income includes what's left over on the month's reimbursements, and Spending is the counted amounts. It can be negative.
_Avoid_: Money saved, savings
_In code_: `netSaved`.

**Money saved**:
What the month put aside, shown on Overview: the rows of type Saved, such as money into brokerage, plus the net change in the savings accounts. The net change is every row on them, hidden and split ones included, so it can be negative. A move from checking to savings counts once, on the savings side, because the other side is a Transfer. It counts twice if only the checking side is typed Saved, and not at all if only the savings side is, since nothing stored links the two. Combined adds each row's USD amount at its saved rate. Under the figure, Overview names each savings account with no row on or after the month's last day, and says how far its rows go. It can't know whether the account was quiet or a statement isn't imported, so it doesn't say.
_Avoid_: Net saved, savings
_In code_: `moneySaved`, from rows with the `type` `saved` and `netChangeByMonth` in `features/savings/`. `newestRowsText` says how far the rows go.

**Savings line**:
In the Overview's trend, what the view's savings accounts held together at each month's end. It starts at the first month where every one of them has a savings balance. After its last known balance an account counts at that, and the note gives the day up to which every account's is known. When even the current month lacks one, it's the running total of their net change since the first of the 12 months, or since the month of their first row when that's later. The months before that row show no figure. A note says from which month and why. Combined converts Germany's balances at the newest saved rate on or before each month's end.
_Avoid_: Money saved, Net saved
_In code_: `buildSavingsTrend` in `features/savings/savingsChart.ts`.

**Brokerage line**:
In the Overview's trend, the running total of the rows of type Saved since the first of the 12 months. It's what was moved in, not what the investments are worth. A view with no Saved rows in those months has no such line.
_Avoid_: brokerage balance, portfolio value
_In code_: the `brokerage` series of `buildSavingsTrend`.

**Savings balance**:
What a savings account held at the end of a day. Overview shows it for the end of the month shown, or the newest one in the current month, and Settings shows today's, each dated by the newest day it knows of. It's the bank's own running balance on the newest day with rows, which Chase's files carry, or it's worked out from an entered balance. The newer of the two is used, and the entered one on the same day. It counts every row, hidden and split ones included, so reviewing or categorizing rows never changes it. There's none before the account's first row or entry, whichever is earlier. Combined adds both countries' in USD, the German one at the newest saved rate on or before its date.
_Avoid_: Money saved, Net saved, savings (alone)
_In code_: `balancesAt` in `features/savings/`, from accounts with `is_savings`, the `balance_minor` of their rows, and `savings_balances`. `buildSavingsTile` gives Overview's text, and `buildSavingsSection` Settings'.

**Entered balance**:
What the owner says a savings account held at the end of a day, with that day's rows already in it. There's one a day at most on each account. A later date is the entry plus the rows after it, and an earlier one is the entry less the rows since. With several, the closest to the date is used, and the newer when two are as close. It never changes a date the bank's own balance settles before it. Settings lists them under Balances You Entered.
_Avoid_: opening balance, adjustment, manual balance
_In code_: `SavingsEntry`, from the `savings_balances` table, where its day is `balance_on`.

**One chain**:
Said of a day whose rows, put in some order, each start at the balance the one before left. Stored rows don't keep the statement's order, so the day's balance is where the chain ends. When money went in and out again, the day ends where the day before did. A day that isn't one chain, or that has the same row twice, gives no balance, and the newest earlier day that does is used, with that day's date.
_Avoid_: running total
_In code_: `endOfDay` and `possibleEnds`, private to `features/savings/balancesAt.ts`.

## Data

**Backup**:
One zip of everything the owner has stored, made and downloaded with Back Up on Settings: a CSV for each table, to read, and the exact copy. It holds every row, hidden rows and German rows under US Only included. Everything is read twice, and the backup is made only if both reads match. It holds nothing about the login's password or authenticator.
_Avoid_: export, snapshot
_In code_: `makeBackup`, `BackupFile`, in `features/data/`.

**Exact copy**:
The `data.json` file in a backup, which a restore reads. It holds every stored value as it was read, with a format version, the time it was made and each table's count. The CSVs differ from it: they show amounts as decimals and make formula-like text safe.
_Avoid_: dump, raw data
_In code_: `BackupData`, `BACKUP_TABLES` and `BACKUP_FORMAT_VERSION` in `features/data/backupFormat.ts`.

**Restore**:
Loading a backup into a new, empty Supabase project, under that project's one login, with every ID, pair, label and bank value as it was. The owner runs it from a terminal, and there is none in the app. It only adds rows, and refuses a project that already holds one. Restoring a paused project is Supabase's own button, and loads no backup.
_Avoid_: import, recover
_In code_: `restoreBackup`, in `features/data/`, run by `scripts/restore.ts`.
