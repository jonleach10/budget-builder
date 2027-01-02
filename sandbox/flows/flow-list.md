# Flow list

Every user flow in Budget Builder, written as behavior. The launch check's features line runs each flow here, at phone and desktop widths, in the local sandbox. The sandbox flows in this folder automate some of them. GitHub runs those on every pull request, in development and production mode, in WebKit on Linux. The owner's Mac runs them in WebKit on macOS.

A flow names where it starts, what the user does, and what they should see. It names screens, buttons and messages as the screens show them. It never names a selector.

## Keeping it complete

The first two rules are also review criteria in `CLAUDE.md`, so a review checks them.

- A ticket that adds a screen, a route or a new way through a screen adds its flows here, in the same PR.
- A ticket that changes what a flow does or shows updates that flow.
- A screen the features line reaches that isn't on this list is reported as a missing flow.
- A ticket that adds a flow file, or adds or removes a test in one, updates `sandbox/shards.ts`, in the same PR. GitHub's check fails until it does.
- A ticket that adds a screen gives it a line in `screenList.ts`, in the same PR, so it's loaded and scanned for accessibility. The unit tests fail until it does.

## How to read a flow

- **Session**: who is logged in when the flow starts.
  - **Fake owner**: the sandbox's owner, with MFA, and its synthetic rows.
  - **Second user**: a second synthetic user with its own MFA and no rows. #118 adds it. It has chosen US and Germany, so it never sees the setup step.
  - **Setup user**: a third synthetic user with a password, no authenticator and no rows, for MFA setup. #118 adds it. Reseed after AUTH-05, which gives it an authenticator.
  - **US Only owner**: a synthetic owner with MFA who chose US Only, with the three Chase accounts and 12 full months of their rows, and no German account. Run a shot as it with `--as us-only-owner`.
  - **New owner**: a synthetic owner with MFA who hasn't chosen countries yet, and no rows. Signing in opens the setup step. Reseed after CTY-01, which chooses for it. Run a shot of `/setup` as it with `--as new-owner`.
  - **None**: no one is logged in.
- **Release**: when the flow has to pass.
  - **Go-live**: before the app goes live with the owner's data (#72).
  - **Before public launch**: before the public intro and demo go live (#79). These screens aren't built yet.
- **Changes**: what the flow stores. A run resets the rows after any flow that changes something. "Nothing" means the flow only reads.
- **Widths**: every flow runs at a phone width (390 wide) and a desktop width (1280 wide). Where the phone shows something different, the flow says so. The sandbox flows run in desktop Safari, so phone width there is a narrow window with a mouse. Only Import tells the two apart: it decides by the pointer, so a touch phone gets IMP-05 and a narrow laptop window gets IMP-06.
- **Automated in**: the sandbox flow file that already covers it, if one does.

Months in the sandbox: for the fake owner, the seed fills the 5 months up to the current one and leaves the second of them empty. For the US Only owner, it fills the 12 months up to it. It has no row after today, so the current month has few rows or none in its first days. "Last month" means the month before the current one, which is complete. Before the 5 months, the 14th and 13th months back hold the dinners and reimbursements of RMB-04 and nothing else.

## Routes and their flows

| Route | Screen | Flows |
| --- | --- | --- |
| `/login` | Log In to Budget Builder | AUTH-01, AUTH-02, AUTH-04, AUTH-05, AUTH-06, AUTH-08, AUTH-10, AUTH-11, NAV-03, ERR-14 |
| `/login/mfa` | Enter Code | AUTH-01, AUTH-03, AUTH-04, AUTH-07, AUTH-08, AUTH-10, AUTH-12, NAV-03, ERR-14 |
| `/login/mfa/setup` | Set Up Authenticator | AUTH-05, AUTH-07, AUTH-08, NAV-03 |
| Any address, with a saved session, while the login service is out | Login Unavailable | AUTH-09 |
| `/setup` | Choose Your Countries | CTY-01, NAV-03 |
| `/setup/accounts` | Add Your Accounts | ACT-02, CTY-01, CTY-09, NAV-03 |
| `/` | Overview | AUTH-01, NAV-01, NAV-03, OVR-01 to OVR-09, EMPTY-01, CTY-02, ERR-08, ERR-09, SEC-01, RMB-03, RMB-04, SPL-04 to SPL-06 |
| `/budget` | Budget | NAV-01, NAV-03, NAV-04, BUD-01 to BUD-10, ACT-07, EMPTY-01, EMPTY-02, CTY-03, CTY-09, ERR-01 to ERR-04, ERR-06, ERR-07, ERR-09, RMB-03 to RMB-06, SPL-04, TRP-08, TRP-09 to TRP-11 |
| `/trips` | Trips | NAV-01, NAV-03, TRP-01 to TRP-13, EMPTY-01, CTY-06, RMB-02, SPL-01 |
| `/trips/{trip}` | The trip's name | TRP-01 to TRP-07, TRP-09, TRP-10, TRP-12, TRP-13 |
| `/accounts` | Accounts | NAV-01, NAV-03, NAV-04, ACC-01 to ACC-13, ACC-20 to ACC-28, ACC-30 to ACC-37, ACT-01, ACT-03 to ACT-07, LATE-01, LATE-02, LATE-06, EMPTY-01, CTY-04, CTY-09, RMB-03, SPL-04 |
| `/recurring` | Recurring | NAV-01, NAV-03, REC-01 to REC-07, EMPTY-01, CTY-06, RMB-02, SPL-01 |
| `/transactions` | Transactions | NAV-01, NAV-03, TXN-01 to TXN-10, LATE-01, LATE-08, LATE-12, ACC-30, EMPTY-01, IMP-07, CTY-05, CTY-09, ERR-09, RMB-04, RMB-05, RMB-07, SPL-01, SPL-03, SPL-05, SPL-06, SPL-08 to SPL-11, SPL-13, SPL-14, TRP-05, TRP-09 to TRP-11, REC-06 |
| `/review` | Review Inbox | NAV-01, NAV-03, NAV-04, REV-01 to REV-14, LATE-01, LATE-03, LATE-10, EMPTY-01, CTY-06, RMB-06, RMB-08 to RMB-11, SPL-08, SPL-12, TRP-06 |
| `/import` | Import | NAV-01, NAV-03, IMP-01 to IMP-07, ACT-05, EMPTY-01, CTY-07, ERR-03, ERR-10 |
| `/rules` | Rules | NAV-01, NAV-03, RUL-01 to RUL-07, LATE-01, LATE-07, EMPTY-01, CTY-06, CTY-10, TXN-10, ERR-12 |
| `/settings` | Settings | AUTH-10, NAV-01, NAV-03, OVR-05, SET-01 to SET-12, LATE-01, LATE-04, LATE-05, LATE-06, LATE-09 to LATE-11, EMPTY-01, EMPTY-02, CTY-08, CTY-09, ERR-03, ERR-11, ERR-13, SPL-07 |
| `/test-error` | Test Error, which no screen links to | ERR-03, ERR-05, ERR-09 |
| Any other address | Page Not Found | NAV-02, ERR-09, SEC-01 |

Every screen in the table is also in A11Y-01. Log out is AUTH-04 and AUTH-06. Routes the demo adds are under [Before public launch](#before-public-launch).

## Log in and log out

### AUTH-01 Log in with a code

- **Session**: Fake owner, logged out at the start.
- **Release**: Go-live.
- **Changes**: Nothing stored. Starts a session.
- **Start**: `/login`.

1. Enter the owner's email and password, then click Log In.
2. On Enter Code, enter the current 6-digit code from the authenticator, then click Verify Code.

**Result**: the Overview opens at `/`. The sidebar lists every screen.

### AUTH-02 Wrong password

- **Session**: None.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`.

1. Enter the owner's email and a wrong password, then click Log In.

**Result**: the page stays on Log In and shows "The email or password is incorrect. Check them and try again." The password field is empty.

### AUTH-03 Wrong code

- **Session**: Fake owner, logged out at the start.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`.

1. Log in with the owner's email and password.
2. On Enter Code, enter a wrong 6-digit code, then click Verify Code.

**Result**: the page stays on Enter Code and shows "That code is incorrect. Enter the current code from your authenticator app." The code field is empty. Entering the right code then opens the Overview.

### AUTH-04 Log out before the code

- **Session**: Fake owner, logged out at the start.
- **Release**: Go-live.
- **Changes**: Nothing stored. Ends the session.
- **Start**: `/login`.

1. Log in with the owner's email and password.
2. On Enter Code, click Log Out.
3. Go to `/budget`.

**Result**: step 2 opens Log In. Step 3 opens Log In too.

### AUTH-05 Set up the authenticator

- **Session**: Setup user, logged out at the start.
- **Release**: Go-live.
- **Changes**: adds a verified authenticator to the setup user.
- **Start**: `/login`.
- **Automated in**: `setupUser.spec.ts`. The setup works once per seed, so it runs at desktop width, and step 4 at phone width.

1. Log in with the setup user's email and password.
2. Set Up Authenticator opens, with a QR code and a key to enter by hand.
3. Add the key to an authenticator, enter the 6-digit code it shows, then click Verify Code.
4. Log out, then log in again.

**Result**: step 3 opens Choose Your Countries, because the setup user hasn't chosen any. In step 4, the password now leads to Enter Code, not Set Up Authenticator. A wrong code at step 3 shows the same message as AUTH-03. Log Out on Set Up Authenticator opens Log In.

### AUTH-06 Log out from the sidebar

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing stored. Ends every session the fake owner has, on every device.
- **Start**: `/budget`, in a session logged in for this flow, not the saved one.

1. Click Log Out at the foot of the sidebar. On a phone, open the menu at the top left first.
2. Use the browser's Back button, then reload.

**Result**: step 1 opens Log In. Step 2 shows Log In, not Budget.

**Run this flow last.** Log Out signs out everywhere, by design (owner's decision, 2026-11-08): it ends every session the fake owner has, including the saved one the other flows use. Any fake-owner flow after it fails until the owner logs in again.

### AUTH-07 Pages a half-finished log in can't reach

- **Session**: Fake owner, logged out at the start.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`.

1. Log in with the owner's email and password, and stop at Enter Code.
2. Go to `/`, `/budget`, `/accounts`, `/transactions`, `/review`, `/import`, `/rules`, `/settings` and `/login/mfa/setup` in turn.

**Result**: each address opens Enter Code at `/login/mfa`. No app screen shows.

### AUTH-08 Log-in pages once logged in, and app pages once logged out

- **Session**: Fake owner for steps 1 and 2. None for steps 3 and 4.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`, logged in.

1. Logged in, go to `/login`, `/login/mfa` and `/login/mfa/setup` in turn.
2. Each one opens the Overview at `/`.
3. Logged out, go to `/`, `/budget`, `/accounts`, `/transactions`, `/review`, `/import`, `/rules`, `/settings`, `/login/mfa` and `/login/mfa/setup` in turn.
4. Each one opens Log In at `/login`.

**Result**: as in steps 2 and 4.

### AUTH-09 The login service is out

- **Session**: Fake owner, with a session that has just expired.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, with the sandbox's login service paused so that it never answers.
- **Automated in**: `authOutage.spec.ts`.

1. Open `/budget`, then `/login`.
2. Open `/budget` again. Start the login service, then click Try Again.
3. On Settings, type a new category's name. Pause the login service, then click Add Category.
4. With the login service paused, click Rules in the sidebar. On a phone, open the menu at the top left first.

**Result**: in step 1, each address shows Login Unavailable within about 3 seconds, with "The login service can't be reached, so this page can't open. Try again in a few minutes." The address stays the same, and no figure or sidebar shows. Step 2 opens Budget, still logged in. Step 3 shows "The server can't be reached. Check your connection and try again.", the name stays in the field, and nothing is stored. Step 4 ends on Login Unavailable at `/rules`.

With no saved session there's nothing to check, so Log In opens as usual. If a run is stopped halfway, the login service can stay paused: `docker unpause supabase_auth_budget-builder-sandbox` starts it again.

### AUTH-10 A save after logging out in another tab

- **Session**: Second fake user, in two tabs.
- **Release**: Go-live.
- **Changes**: Adds one category to the second user.
- **Start**: `/settings` in both tabs.
- **Automated in**: `loggedOutSave.spec.ts`.

1. In the first tab, type a new category's name. In the second, click Log Out.
2. In the first tab, click Add Category, then Back Up.
3. Click Log In, and log in with the code in the tab it opens. An authenticator code works once, so wait for a new one.
4. Go back to the first tab and click Add Category again.

**Result**: step 2 stores nothing and says "This change wasn't saved, because you're logged out. Log in, then try again here.", with a Log In button. Back Up says "No file was made, because you're logged out. Log in, then try the backup again.", with the same button. The name stays in the field, and the address stays `/settings`. Step 4 adds the category.

A lost connection still says "The server can't be reached. Check your connection and try again." (AUTH-09).

### AUTH-11 Type before Log In has loaded

- **Session**: Logged out.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`, on a connection slow enough that the page shows before its code has loaded.
- **Automated in**: `earlyTyping.spec.ts`, which holds the code back.

1. Type the email and the password straight away. Wait until the code has loaded, then click Log In.
2. Open `/login` again. Type both, and press Return before the code has loaded.

**Result**: in step 1 both stay, and Enter Code opens. Neither is in the browser's console. In step 2 the page loads again, and neither the email nor the password is in the address.

### AUTH-12 Type the code before Enter Code has loaded

- **Session**: Second fake user, logged in with the password only.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login/mfa`, on a connection slow enough that the page shows before its code has loaded.
- **Automated in**: `earlyTyping.spec.ts`, which holds the code back.

1. Type any 6 digits and press Return before the code has loaded.
2. Type the authenticator's code straight away. Wait until the code has loaded, then click Verify Code. An authenticator code works once, so wait for a new one if it was just used.

**Result**: in step 1 the page loads again, and the digits aren't in the address. In step 2 the code stays, and Overview opens. The code isn't in the browser's console.

## Moving around

### NAV-01 The sidebar reaches every screen

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `screens.spec.ts` (each screen loads at both widths).

1. Click each sidebar item in turn: Overview, Budget, Trips, Accounts, Recurring, Transactions, Review Inbox, Import, Rules and Settings.
2. On a phone, open the menu at the top left before each click.
3. On a desktop, use Toggle Sidebar at the top of the sidebar to fold it to icons, then open it again.

**Result**: each item opens its screen, with a heading that names it, and marks itself as the current item. On a phone, the menu closes after each click. No screen scrolls sideways.

### NAV-02 An address that isn't a screen

- **Session**: Fake owner, then None, then the second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/no-such-page`.
- **Automated in**: `errorPages.spec.ts`, at both widths.

1. Logged in, go to `/no-such-page`.
2. Click Go to Overview.
3. Logged out, go to the same address.
4. Log in with the second user's email and password, stop at Enter Code, then go to the same address.

**Result**: step 1 shows "Page Not Found" and "There's no page at this address. Check the address, or go to the Overview.", beside the sidebar, with no screen selected. On a phone, the menu is at the top left. The browser's tab reads "Page Not Found · Budget Builder". Step 2 opens the Overview, step 3 opens Log In, and step 4 opens Enter Code.

### NAV-03 Every screen names its tab

- **Session**: Fake owner for steps 1 to 3. None, then the second user, for step 4. Setup user for step 5. New owner for step 6.
- **Release**: Go-live.
- **Changes**: Nothing, except step 6, which runs as part of CTY-01 and chooses the new owner's countries.
- **Start**: `/`.
- **Automated in**: `titles.spec.ts` (steps 1 to 4), `setupUser.spec.ts` (step 5) and `countriesSetup.spec.ts` (step 6).

1. Go to each sidebar screen by its address.
2. From the Overview, click each sidebar item in turn, ending on Overview. On a phone, open the menu at the top left before each click.
3. Use the browser's Back button.
4. Logged out, go to `/login`. Log in with the second user's email and password, and stop at Enter Code.
5. Log in with the setup user's email and password, and stop at Set Up Authenticator.
6. Log in as the new owner, choose countries, and stop at Add Your Accounts.

**Result**: the browser's tab reads the screen's name, then the app's, such as "Budget · Budget Builder". The name is the one in the sidebar, or the screen's heading where the sidebar doesn't list it: "Enter Code", "Set Up Authenticator", "Choose Your Countries" and "Add Your Accounts". Log In's tab reads "Log In · Budget Builder". After each click in step 2, a screen reader hears the new screen's name, with or without the app's name after it. Step 3 brings back the title of the screen before. No title names an account, a month or an amount.

### NAV-04 A page change whose request is lost

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, `/budget` on the month 2 months ago, then `/review`, on a connection that drops one request.
- **Automated in**: `lostPages.spec.ts`.

1. On Accounts, select Sandbox Girokonto and, before its page arrives, click This Month. Lose the request for This Month.
2. Do step 1 again from the start, but lose the request for Sandbox Girokonto instead. Then let This Month arrive.
3. On Budget, click Previous month and, before its page arrives, click Next month. Lose the request for the next month.
4. Do step 3 again from the start, but lose the request for the previous month instead. Then let the next month arrive.
5. On each screen, hover over the same link, This Month or Next month, and click it before its page arrives. Lose the request.
6. Go to `/review` and click No Merchant. Click Review Inbox in the sidebar, then No Merchant again. Type a label in a row, and don't save it. Hover over Rules in the sidebar, without clicking, and lose its request. On a phone, open the menu for each sidebar link.

**Result**: in step 6 nothing changes: the No Merchant tab stays open, and the typed label is still there. In steps 1 to 5 the app always ends on the last choice, and stays there: Sandbox Girokonto for This Month in steps 1 and 2, last month's budget in steps 3 and 4, and the page the link names in step 5. The address, the controls and the figures agree, just as when that address is opened on its own. The page is never empty. The browser loads the last choice in full. In production mode the hover in step 5 fetches the page ahead, so the lost request is the hover's own. In development mode it's the click's.

### NAV-05 Back straight after a view or a tab

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget?view=us`, then `/review?section=no-merchant`.
- **Automated in**: `quickBack.spec.ts`, where Back comes in the same moment as the click. Steps 1 and 2 at both widths, the others at desktop width.

1. On Budget, click Germany. Then click Combined, and go back at once with the browser's Back button.
2. Go forward, then back twice.
3. Open Germany and click Save Budget on a slow connection. Before it has saved, click Combined, then US. Go back twice, then forward.
4. On the Review Inbox, click Possible Transfers, and go back at once.

**Result**: step 1 shows Germany, with Germany lit in the switcher and amounts in EUR, as its address says. Step 2 shows Combined, Germany, then US. In step 3 the page shows Combined, Germany, then Combined, each as its address says, while the save still runs, and it stays there when the save is done. Step 4 shows No Merchant.

## Overview

### OVR-01 Read the month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.

1. Look at the current month in the US view.

**Result**: the Overview shows Budgeted, Spent and Remaining, a meter for how much is used, and Income, Net Saved, Money Saved and Savings Balance, four across on a desktop and two by two on a phone. A line says how many rows need review and aren't in the budget totals, and it links to the Review Inbox. With none, as in the first days of a month, it says "No rows need review." and isn't a link. The 12-Month Trend shows a chart of Income and Spending ending at the current month, and under it one of Savings, with Brokerage when the view has Saved rows, as OVR-07 checks. On a phone, Remaining comes first.

### OVR-02 Change the view and the month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.

1. Click Germany, then Combined, then US.
2. Click Previous month twice, then Next month once.
3. Reload the page.

**Result**: Germany shows EUR. Combined shows USD, and its subtitle says budgets use the first-of-month rate and spending uses each row's saved rate. Combined alone has Since Last Month, between the month's figures and the trend, as OVR-08 checks. The month name changes with each click, and the figures change with it. The address keeps the month and the view, so the reload shows the same month and view.

### OVR-03 The trend as a table

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.

1. In 12-Month Trend, click Show Table.
2. Click Show Chart.

**Result**: step 1 swaps both charts for one table by month, with Income, Spending and Savings, and Brokerage when it has a line. The note about the savings lines is above it. Step 2 brings the charts back. The page fits a phone with no sideways scroll. There, with a savings line, each month is a card with its figures in place of a table row.

### OVR-04 Combined with no saved rate

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`, with the address set to Combined and a month before the seed's first row, such as 15 months ago.

1. Open Combined for that month.

**Result**: in place of the figures, a panel says Combined figures need a saved EUR rate for that month, and that rates are saved during import. US and Germany still show for that month.

### OVR-05 Read the savings balance

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `savingsBalance.spec.ts`.

1. Read Savings Balance and Money Saved for the current month in the US view, then Savings Balance for last month.
2. Click Previous month twice.
3. Open last month in Combined.
4. Open a month from before the savings account's first row, in the US view.
5. Open last month in Germany, then click Enter a balance in Settings.

**Result**: in step 1 the tile shows the newest balance the bank gave Sandbox Savings, then the one at last month's end, each with its own date, such as "As of Oct 27". The year is added when it isn't this year. In step 2 the figure and its date change with the month. The second month back has no rows, so it shows the balance from the month before it, with that date. In step 3 the tile shows the US balance and says "US only, as of Oct 27. Germany has no balance yet.", with the link Enter a balance in Settings. Steps 4 and 5 show "No balance yet" and the same link, which opens Settings. Under Money Saved, a line names each savings account in the view with no row on or after the month's last day: in step 1 "Sandbox Savings has no rows after Oct 27.", with its newest row's date, and in step 3 also "Sandbox Commerzbank Savings has no rows yet." In step 2 the second month back has no such line, because the account has newer rows. Nothing scrolls sideways.

### OVR-06 A savings balance that was entered

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: rows and entered balances on Sandbox Commerzbank Savings, put straight into the database and taken out again.
- **Start**: `/`, in Germany, for last month. The account holds €9,850.00 at the end of the 10th, as the owner entered it, with one row before that day in the month and two after. One of the two is hidden.
- **Automated in**: `savingsEntries.spec.ts`.

1. Read Savings Balance.
2. Click Previous month.
3. Open last month in Combined.

**Result**: step 1 shows €9,662.40, which is the entry and both rows after it, dated by the newer one. Step 2 shows €9,750.00, which is the entry less the row before it, dated by that month's own row. Step 3 shows $18,444.75, both accounts in USD, and says "US as of Oct 27, Germany as of Oct 20" with last month's dates. No view has the link to Settings. Nothing scrolls sideways.

### OVR-07 Savings and Brokerage over the year

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: two rows last month, put straight into the database and taken out again: $500.00 from Checking into brokerage, typed Saved, and €100.00 into Sandbox Commerzbank Savings.
- **Start**: `/`, last month, US view.
- **Automated in**: `savingsChart.spec.ts`.

1. Read Money Saved, then the note under Savings and Brokerage, and point at last month in that chart.
2. Click Show Table.
3. Open last month in Germany.
4. Open last month in Combined.

**Result**: in step 1 Money Saved is $1,503.12: $500.00 into brokerage and the $1,003.12 the savings account gained. The $250.00 of that from Checking counts once. The note says that Savings shows month-end balances, with their first month and why when they start partway through the 12, and their last day when the current month has none, and that Brokerage shows money moved in, with the day the 12 months start, and not market value. The tooltip has $8,009.36 for Savings and +$500.00 for Brokerage, whose line is dashed. Step 2 shows one table with Income, Spending, Savings and Brokerage, and the same note. On a phone it's a card for each month, with all four figures in view. In step 3 Money Saved is €100.00, and there's no Brokerage line. Savings shows the change since the 1st of last month, the month of the account's first row, with a plus sign, and the note says it's because Sandbox Commerzbank Savings has no balance yet. The months before it say "No rows yet" in place of a figure, and have no dot. In step 4 Money Saved is $1,611.12, with the €100.00 as $108.00, and the note says Savings shows the change, from which month, and that it's because Germany has no balance yet. The page never scrolls sideways.

### OVR-08 What changed since last month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: rows and exchange rates in five months long before the seed's, put straight into the database and taken out again. The first month has $2,145.50 on Sandbox Card, €1,180.00 on Sandbox Girokonto at 1.11, and a €50.00 row that needs review. The second has $2,013.20, and €1,245.00 at 1.052. The third has $2,100.00 and the fourth $2,025.35, with no euros. The fifth has €900.00 at 1.08, with no dollars.
- **Start**: `/`, in Combined, for the second month.
- **Automated in**: `sinceLastMonth.spec.ts`.

1. Read Since Last Month.
2. Click Germany, then US, then Combined.
3. Click Next month, and read it again.
4. Click Next month once more.
5. Click Next month a last time.
6. Open the first month in Combined.

**Result**: step 1 shows -$132.36, and says Spent is lower than in the first month, when it was $3,455.30. Three lines add up to it: US spending -$132.30, Germany spending +$72.15 at the first month's average rate, and Currency effect -$72.21, with both months' average rates, $1.0520 and $1.1100. A sentence says that the euro cost fewer dollars and lowered Spent, and a last line that 1 row in the first month needs review and isn't counted. In step 2 the Germany and US views have no such card, and Combined has it again. Step 3 shows -$1,222.94, and Currency effect is a muted $0.00, because no Germany spending is counted in the third month, as its line says. Step 4 shows -$74.65 with no lines, and says all of it is US spending. Step 5 shows -$1,053.35. The Currency effect line says that no Germany spending is counted in the fourth month, and a line under the three says that no US spending is counted in the fifth. Step 6 shows no figure, and says no spending is counted in the month before, so there's nothing to compare. Nothing scrolls sideways.

### OVR-09 The month in progress, since last month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: €100.00 on Sandbox Girokonto last month at 1.10, and €100.00 this month at 1.05, put straight into the database and taken out again. German rows that other flows typed as Spending in those months are hidden, and shown again after. Countries is switched to US Only for step 2, and back after it.
- **Start**: `/`, in Combined, for the current month.
- **Automated in**: `sinceLastMonth.spec.ts`.

1. Read Since Last Month.
2. Switch to US Only, and open the same address.

**Result**: step 1 says, before the figure, that the month isn't over, so its spending so far is compared with all of last month, and the line under the figure starts "Spent so far". Germany spending is $0.00, because the euros are the same, and Currency effect is -$5.00. The last line says how many of last month's rows need review. In step 2 the page has no Since Last Month, and nothing on it names Germany, Combined or the euro. Nothing scrolls sideways.

## Budget

### BUD-01 Read the budget and open a category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, last month, US view.
- **Automated in**: `budget.spec.ts`.

1. Click Groceries.
2. Click Groceries again.

**Result**: the table lists each category with Budgeted, Spent, Remaining and a Used meter, and a Total row. Step 1 shows Groceries' rows under it, each with its date, description, account and amount. A row with a label shows the label, with its bank text under it. Step 2 hides them. On a phone, categories are cards, Totals sit above them, and the rows are a list.

### BUD-02 Change an amount and save

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one budget amount, for that category, month and country.
- **Start**: `/budget`, current month, US view.

1. Change the amount for Dining.
2. Click Save Budget.
3. Reload the page.

**Result**: a notice says "Budget saved." Dining's Remaining and the Total change to match. The reload keeps the new amount. The Overview for the same month shows the new Budgeted total.

### BUD-03 An amount that can't be saved

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: two US budget amounts for the month a year back, in step 3.
- **Start**: `/budget`, last month, US view.
- **Automated in**: `budget.spec.ts`.

1. Enter `abc` for one category, `-5` for another and `10,000,000.01` for a third.
2. Click Save Budget, then reload.
3. Go back to the month a year ago, enter `10,000,000.00` for two categories and click Save Budget. Reload.

**Result**: under each field, an error asks for a valid amount: "Enter an amount such as 450.00.", "Enter an amount of 0.00 or more." and "Enter 10,000,000.00 or less." Nothing is saved, and the reload shows the old amounts. Step 3 saves both, because 10,000,000.00 is the largest amount a category can have. After its reload the month still opens, with a Budgeted total of $20,000,000.00. On a phone, nothing scrolls sideways.

### BUD-04 Copy a month's amounts

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds the US budget amounts for next month, copied from the current month.
- **Start**: `/budget`, current month, US view.

1. Click Next month.
2. A panel says there's no budget for that month and offers to copy the current month. Click its Copy button.

**Result**: a notice says the amounts were copied from the current month. The table shows the copied amounts. Germany for next month still offers its own copy. An amount typed before clicking Copy is in BUD-09.

### BUD-05 Germany and Combined

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, last month.

1. Click Germany.
2. Click Combined.

**Result**: Germany shows amounts in EUR, and they can be edited. Combined shows USD amounts that can't be edited, and it has no Save Budget button. Its subtitle names the first-of-month rate it uses.

### BUD-06 Rows that need review

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, last month.
- **Automated in**: `review.spec.ts`.

1. Click the line that says how many rows need review.

**Result**: the Review Inbox opens.

### BUD-07 Combined with no saved rate

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, with the address set to Combined and a month before the seed's first row, such as 15 months ago.

1. Open Combined for that month.

**Result**: a panel says Combined figures need a saved EUR rate for that month. The month and view controls still work.

### BUD-08 Save from a page left open on another device

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds every US budget amount for next month and for an earlier month that had none, and changes US amounts for Dining, Groceries and Gas in other months before the current one. Step 6 adds a category and deletes it, and changes Germany's Groceries for last month.
- **Start**: `/budget`, US view, open in two windows on the same month. The second window stands in for the other device.
- **Automated in**: `budgetSaves.spec.ts`. The first step runs at phone width and the others at desktop width. Step 6's message is checked at both.

1. On next month, copy the amounts in the second window. In the first, still blank, enter an amount for Dining and click Save Budget. Reload it.
2. On another month with no budget, do the same, but first type a digit in Groceries in the first window and delete it. Press Enter in Dining to save. Then change Dining, press Enter, click back into it before the save is done, and once it is, type the first amount again and press Enter.
3. On a month with a budget, change Groceries and save in the second window. In the first, change Dining and save. Reload it.
4. On another month with a budget, change Groceries and save in the second window. In the first, change Groceries to a different amount and save. Reload it.
5. On another month with a budget, clear Gas and save. Reload the page.
6. Add a category, Pets, in Settings in the second window. In the first, open last month in the Germany view and enter 50 for Pets. Delete Pets in the second window. In the first, change Groceries and click Save Budget, then click it again. Reload the page.

**Result**: a save changes only the amounts edited on that page. Steps 1 and 2 keep every copied amount and store the new one for Dining. After the first Enter in step 2, the notice has focus, so it's in view. After the second, the field that was clicked keeps it, and takes what's typed. Step 3 keeps both changes. Step 4 keeps the amount saved last, with no warning. Step 5 shows Gas as 0.00. In step 6, the first save says "The budget wasn't saved. Try again.", Pets leaves the page, and a message says "Pets was deleted, so the amount typed for it (50) isn't saved." The second save stores Groceries, and the message goes.

### BUD-09 Type during a save or before a copy

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: three US budget amounts for last month, the Germany budget amounts for next month, and every US budget amount for two months that had none.
- **Start**: `/budget`, last month, US view, on a connection slow enough to type while the button says "Saving...".
- **Automated in**: `budgetSaves.spec.ts`, at desktop width.

1. Change Dining and Gas and click Save Budget. While it saves, change Groceries, and change Dining again.
2. Click Save Budget again and reload the page.
3. Open next month in the Germany view. Enter an amount for Groceries, then click the panel's Copy button.
4. Click Save Budget and reload the page.
5. On a US month with no budget, enter an amount for Groceries and click Save Budget. While it saves, empty Groceries again, then cut the connection so the save fails. Reconnect. Copy the month's amounts in a second window. In the first, enter an amount for Dining and save. Reload it.
6. On another US month with no budget, enter an amount for Dining and click Save Budget. While it saves, copy the month's amounts in a second window. In the first, type a digit in Groceries and delete it, and change Shopping. When the save is done, save again and reload.

**Result**: after step 1's notice says "Budget saved.", Groceries and Dining still show what was typed last, Gas shows its saved amount, and the Total counts only what was saved. Step 2 stores the rest. After step 3, Groceries still shows the typed amount, and the other categories show the copied ones. Step 4 stores the typed amount. In step 5, the message about the lost connection has focus, though Groceries was being edited. Steps 5 and 6 keep the copied Groceries amount and store Dining. Step 6 also stores the typed Shopping amount. In step 6, the Copy button is gone while the save runs.

### BUD-10 Type an amount before the page has loaded

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: One amount, and puts it back.
- **Start**: `/budget`, on a connection slow enough that the page shows before its code has loaded.
- **Automated in**: `earlyTyping.spec.ts`, which holds the code back.

1. Change the amount for Groceries straight away. Wait until the code has loaded, then click Save Budget. Reload.
2. Change it again without saving, and go to the previous month.

**Result**: in step 1 the amount stays, the save sends it and no other, and the reload shows it saved. In step 2 the other month shows its own amount.

## Accounts

The sandbox has five accounts: Sandbox Checking, Sandbox Savings, Sandbox Card and Sandbox Girokonto, with rows, and Sandbox Commerzbank Savings, with none. With no period in the address, the page covers Last 3 Months, the three full months before the current one. The default seed fills the 5 months up to the current one, leaving the second of them empty, so a comparison often shows "New". Sandbox Card has Spending in all 9 categories each month, through a rule for each of 7 card merchants plus the Groceries and Dining rules, except in its first month, which has exactly 7: Health and Insurance start in its second month with rows. Each month Sandbox Card also has a SAMPLE GIFT SHOP row, which a rule makes Personal, and a row whose bank text is only a card number, so it has no merchant key; the seed puts that row in Shopping, as the owner would by hand, so Top Merchants lists No Merchant. Every row on Sandbox Girokonto needs review.

### ACC-01 Open the Account page from the sidebar

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `accounts.spec.ts`.

1. Click Accounts in the sidebar, between Budget and Transactions. On a phone, open the menu at the top left first.

**Result**: the page is titled Accounts, and Accounts is marked as the current item. The Account picker shows the first account by name, Sandbox Card · Ending 2222. The subtitle says amounts are in USD and gives the dates of Last 3 Months, such as "from August 1 to October 31, 2026". Spending by Category lists each category with its Amount, Share and Change, largest first, then a Total row at 100%. Only Spending rows count: no transfer, income or Personal row, no hidden row and no row that needs review. On a phone, each category's share and change sit under its name, and nothing scrolls sideways.

### ACC-02 Switch accounts

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Open the Account picker.
2. Select Sandbox Girokonto · Ending 3333.
3. Reload.

**Result**: step 1 lists all five accounts by name, savings included, each with its last four digits. After step 2, the address holds the account and keeps the period, as From and To months, the subtitle says amounts are in EUR, and the amounts show in euros with no conversion. Every row on the sandbox's Girokonto needs review, so it shows the panel of ACC-13 instead of amounts. The reload keeps Sandbox Girokonto.

### ACC-03 An account with no rows

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Commerzbank Savings · Ending 5555 in the Account picker.
2. Click Go to Import.

**Result**: step 1 shows "No rows in Sandbox Commerzbank Savings" and "Import a statement for this account to see its spending.", with Go to Import. The subtitle says only "Amounts are in EUR.", with no dates, and there's no Spending by Category, no period control and no Open in Transactions. The picker stays, so another account can be chosen. Step 2 opens Import.

### ACC-04 Choose a period with a shortcut

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look at the period row under the title.
2. Click This Month.
3. Click Last 12 Months.
4. Click All Months.

**Result**: step 1 shows four shortcuts, This Month, Last 3 Months, Last 12 Months and All Months, with Last 3 Months lit, then From and To set to the first and last of those months. The card's hint says what Change is against, such as "Change is against May to July 2026, the 3 months before.", and each category and the Total have a Change: a percentage such as "+18%" or "-12%", plain and never coloured, or "New" when the category had no Spending then. A category that had Spending then and none now is listed muted after the others, at $0.00 and -100%. Each click puts its months in the address, lights only its own shortcut, moves From and To, and changes the subtitle, every amount and every change. Step 2 covers the month in progress, "from November 1 to November 8, 2026" on November 8, against the month before. Step 3 covers the 12 full months before the current one, against the 12 before those. Step 4 puts `period=all` in the address, sets From and To to the first and last months with rows, hides the Change column, and the hint says "All Months has no earlier period to compare with, so there's no Change column." On a phone, the shortcuts sit two by two, From and To sit side by side with short months such as "Sep 2026", and nothing scrolls sideways.

### ACC-05 Choose From and To

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select last month in From.
2. Select the earliest month in To.
3. Select the current month in From.
4. Go to `/accounts` with a From after its To in the address, such as `?from=2026-10&to=2026-07`.

**Result**: step 1 covers last month alone. No shortcut is lit, the subtitle says "for" the month, such as "for October 2026", and Change is against the month before. Step 2 is before From, so From moves back to it and the range is that one month. Step 3 is after To, so To moves up to it, and This Month lights. Step 4 falls back to Last 3 Months, as a bad period or none does.

### ACC-06 Open the account viewed last

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing stored on the server. The browser keeps a cookie.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Girokonto · Ending 3333 in the Account picker.
2. Type the Overview's address (`/`), then click Accounts in the sidebar.
3. In the browser's settings, set the `last-account` cookie to an ID that isn't an account, then go to `/accounts`. Set it again, go to `/`, and click Accounts in the sidebar. Then set it to a value that isn't an ID, such as `not-an-account`, go to `/`, and click Accounts in the sidebar.
4. Within a minute, and without reloading: click Overview in the sidebar, then hover over Accounts and click it.
5. Select Sandbox Girokonto · Ending 3333, then repeat step 4. Select Sandbox Card · Ending 2222, then repeat step 4 again.
6. Select Sandbox Girokonto again. Open `/` in a new tab, then hover over Accounts in the sidebar and click it.
7. Clear the `last-account` cookie and open `/` in one tab. Hover over Accounts in the sidebar. In a second tab, go to `/accounts` and select Sandbox Girokonto. Within a minute, go back to the first tab and click Accounts.
8. In the second tab, select Sandbox Card, then go back to the first tab and click Accounts.
9. Clear the `last-account` cookie, set one with the path `/accounts` to Sandbox Girokonto's ID, go to `/`, and click Accounts in the sidebar. Then add one with the path `/accounts` and Sandbox Card's ID beside the new one, and go to `/accounts`.

**Result**: step 2 opens the Account page on Sandbox Girokonto, at `/accounts?account=` and its ID: on every screen, the sidebar's Accounts link names the account viewed last. The `last-account` cookie holds only the account's ID, with no name or figures, and its path is `/`. Step 3 opens the first account, Sandbox Card, each time, as it does with no cookie, and the value that isn't an ID never shows in the link, which is `/accounts`. Step 4 opens Sandbox Card. Step 5 opens Sandbox Girokonto, in EUR, then Sandbox Card, in USD: each time the account shown last, never a kept copy of the one before. Step 6 opens Sandbox Girokonto, and in production mode at once, because the hover fetched it ahead. Step 7 opens Sandbox Girokonto, never the copy of `/accounts` the first tab fetched on Sandbox Card. Step 8 opens Sandbox Card. In step 9, the old cookie opens Sandbox Girokonto, then one cookie is left, with the path `/`. Beside the new one, the old cookie is ignored and removed, so the page stays on Sandbox Girokonto.

### ACC-07 Go back to the period before

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Click This Month, then All Months.
2. Use the browser's back button twice.

**Result**: the first back returns to This Month, with its address, lit shortcut and figures. The second returns to `/accounts` on Last 3 Months.

### ACC-08 Read the donut of Spending by category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look at Spending by Category on Sandbox Card.

**Result**: a donut sits to the left of the list, with "Spending" and the period's Spending in its middle, the same amount as the Total row. Its slices run clockwise from the top in the list's order, and each row in the list has a swatch in its slice's colour. Colours go by place in the list, not by category. Slices of 8% or more carry their share on the ring, except Other, which never does, and every share on the ring is in the list's Share column. With more than 7 categories, the top 6 get a slice each and the rest are grouped into Other, the only hatched slice, and the list shows Other's categories under it with their own Amount, Share and Change. With exactly 7 there's no Other, and the 7th slice is solid. A category at $0.00 or below, such as one that had Spending before and none now, is listed muted after the slices with an empty swatch, and has no slice. A screen reader reads the donut as one image named with its middle figure, such as "Spending by category, $829.14 in all. The list shows every figure.", and the list as usual. On a phone, the donut sits above the list, smaller, and nothing scrolls sideways. On Sandbox Card, Last 3 Months has 9 categories, so the donut has 6 slices and Other.

### ACC-10 See Other and its categories

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look at Spending by Category on Sandbox Card for Last 3 Months.
2. Select the first month with rows in both From and To.

**Result**: step 1 shows 9 categories: 6 rows with their own swatches, then Other, the last slice, hatched on the ring and in its swatch. Other has no share on the ring at any size; its share is in the list. Under Other, on a frosted band, its 3 categories are listed one by one with their own Amount, Share and Change, and Other's Amount is their sum. A screen reader reads each as part of Other, such as "Other: Health". On a phone, Other's categories sit indented under it, each with its share and change on a second line. Step 2 covers a month with exactly 7 categories, so there's no Other and nothing is hatched: the 7th slice and its swatch are a solid, faint blue.

### ACC-09 An account with no Spending

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Savings · Ending 4444 in the Account picker.

**Result**: Spending by Category shows one plain line in place of the donut and the list: "No Spending" and the period's dates, such as "No Spending from August 1 to October 31, 2026.", with "Only Spending rows count here, so transfers and income aren't shown." under it. There's no hint about Change, no donut and no Total. Under the line, Personal and the needs-review line of ACC-12 sit side by side, and Top Merchants says "No merchants to show, because there's no Spending in this period." The period controls stay, because the account has rows. If a category had Spending in the period before, the list stays beside the line with that category muted at $0.00 and -100%, then the Total, and Personal and needs review go under the line. Sandbox Savings has no Spending in any month, so there's no Monthly Spending card either, as ACC-26 checks. On a phone, the line fills the card's width, Personal and needs review follow the card, and nothing scrolls sideways.

### ACC-11 Read the top merchants

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look at Top Merchants on Sandbox Card, below Spending by Category.

**Result**: the card says "Each merchant is named by the bank text of its latest row." and lists at most 10 merchants, ranked from 1, with Merchant, Visits and Total columns, largest Total first. A tie on Total goes to more visits, then to the name. A merchant is every row with the same merchant key: the PPD ID, else the Ordering Party ID, else the bank text ignoring case, or for redacted text, the text left around the placeholder. It's named by the bank text of its latest row in the period, never by a label. A visit is one Spending row at the merchant, refunds included, and a refund lowers the Total. Rows with no merchant key are grouped as No Merchant, muted, which ranks like any merchant; on Sandbox Card it's in the list. Only decided Spending counts, as in the donut: no Personal row such as SAMPLE GIFT SHOP, no row that needs review and no hidden row. A merchant whose refunds outweigh its Spending isn't listed. With no Spending in the period, the card says "No merchants to show, because there's no Spending in this period." On a phone, each merchant's Total sits beside its name and its visits under it, such as "14 visits" or "1 visit", a long name is cut with "...", and nothing scrolls sideways.

### ACC-12 Personal and rows that need review

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look under the donut on Sandbox Card.
2. Click the line that says how many rows need review.

**Result**: step 1 shows, in one frosted box under the donut and beside the list, Personal with its total for the period, less refunds, and "Personal rows aren't in Spending.", then a line such as "4 rows need review and aren't in these totals." with an info icon. Personal rows never appear in the donut or the list, and hidden ones never count. The count is this account's rows in the period that need review. With none, the line says "No rows need review." with a check and no link. Step 2 opens the whole Review Inbox, not filtered to the account. On a phone, the box follows the card, before Top Merchants, and nothing scrolls sideways.

### ACC-13 Every row needs review

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Girokonto · Ending 3333 in the Account picker.
2. Click Go to Review Inbox.

**Result**: every row on Sandbox Girokonto in Last 3 Months needs review, so in place of the donut and the list, Spending by Category shows a panel with a blue edge and an inbox icon: "Every row in this period needs review", a line such as "23 rows need review, so there's no Spending to show yet. They count here once they're decided.", and Go to Review Inbox. There's no Change hint, no donut, no list and no no-Spending line, even if a category had Spending in the period before. Personal stays under the panel, at €0.00, with no separate needs-review line. Top Merchants says there's nothing to show. A period with no rows at all shows the no-Spending line of ACC-09 instead. On a phone, the button fills the panel's width, Personal follows the card, and nothing scrolls sideways. Step 2 opens the Review Inbox.

### ACC-20 Read the monthly trend for Last 3 Months

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Look at Monthly Spending on Sandbox Card, under Spending by Category.
2. Hold the pointer over each month, or move to it with the Tab key.

**Result**: Monthly Spending shows one line, Sandbox Card's Spending in each of the 3 months, with "Spending" beside its last point and no legend. Only Spending counts, as in the list above it. A month with no Spending is a point at $0: the seed leaves the first of these months empty, so its point sits on the $0 line. The year shows under the first month and under any January. There's no hint and no highlighted month. Step 2 shows each month's name and Spending, and a screen reader reads each month as a button named with them, such as "September 2026: spending $2,412.30". On a phone, the chart is shorter and names its first and last months and its range under it, and nothing scrolls sideways.

### ACC-21 One month shows the 12 months up to it

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, with last month in both From and To.
- **Automated in**: `accounts.spec.ts`.

1. Look at Monthly Spending.

**Result**: a hint says "One month has one point, so the chart shows the 12 months up to" the month, such as "October 2026.". The chart has 12 points, ending at the month, with months before the seed's first at $0. The month is highlighted: a frosted band behind it, a larger, brighter point, its name in bold under the chart, and its Spending in a tag above the point, the same amount as the Total row. On a phone, the tag sits to the left of the point and names the month too, such as "Oct $2,630.50", and nothing scrolls sideways.

### ACC-22 This Month in the trend

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Click This Month.

**Result**: Monthly Spending shows the 12 months up to the month in progress, with it highlighted as in ACC-21, and the hint names the current month.

### ACC-23 Last 12 Months in the trend

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Click Last 12 Months.

**Result**: Monthly Spending shows the 12 full months before the current one, a point each, with none highlighted and no hint. The months before the seed's first, and its empty month, are at $0.

### ACC-24 All Months in the trend

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Click All Months.

**Result**: Monthly Spending runs from the account's first month with rows to its last, the same months as From and To, with none highlighted. On Sandbox Card that's the seed's first month to the current one, or to last month if nothing has posted yet this month. Past about 30 months, only every third month is named under the chart, January, April, July and October, with the year under each January; every month is still a point. The sandbox's seed covers only 5 months, so it never reaches that. On a phone, the chart names its first and last months, and nothing scrolls sideways.

### ACC-25 The trend in a period with no Spending

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, with the seed's empty month, the second it covers, in both From and To.
- **Automated in**: `accounts.spec.ts`.

1. Look at the page.

**Result**: Spending by Category shows the no-Spending line of ACC-09, but Monthly Spending stays, because other months in it have Spending. It shows the 12 months up to the empty month, which is highlighted, with its tag at $0.00.

### ACC-26 No trend when every month is $0

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Savings · Ending 4444 in the Account picker.
2. Click All Months.

**Result**: there's no Monthly Spending card, for Last 3 Months or All Months, because every month in the trend is $0 and the no-Spending line already says so.

### ACC-27 The trend as a table

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. In Monthly Spending, click Show Table.
2. Click Show Chart.

**Result**: step 1 swaps the chart for a table of Month and Spending, a row for each point with the same figures. Step 2 brings the chart back. On a phone, the table fits with no sideways scroll of the page.

### ACC-28 A month whose rows all need review

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `accounts.spec.ts`.

1. Select Sandbox Girokonto · Ending 3333 in the Account picker. Every row the seed gives it needs review.
2. Look at Monthly Spending for Last 3 Months.
3. Click This Month.
4. Click Show Table.

**Result**: a month whose rows all need review isn't plotted as $0, which would look like spending stopped. It's a hollow point on the $0 line, and no line is drawn to it. Only the highlighted month gets a "Needs Review" tag, so tags never crowd each other; any other such month shows it by its hollow point, its tooltip, its name for a screen reader and the table. In step 2, the seed's empty month is a point at €0.00, and the two months after it are hollow points with no tag. A screen reader reads each as, for example, "October 2026: spending needs review". In step 3, the month in progress is highlighted with the band, its point stays hollow, and it's the one month with a "Needs Review" tag, though earlier months need review too. "Spending" sits beside the last month that has a figure. A hidden row doesn't count, but any decided row in the month does, even income, so then the month shows its Spending, which may be $0. On a phone, the tag names the month, such as "Nov · Needs Review", and nothing scrolls sideways. In step 4, the table says Needs Review for the month, not €0.00.

### ACC-30 Open the account's rows in Transactions

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `transactionFilters.spec.ts`.

1. On Sandbox Card for Last 3 Months, click Open in Transactions at the foot of the page.
2. Reload.
3. Go back, and click the first category's name in Spending by Category.
4. Go back, and click one of the categories listed under Other.
5. Go back, click All Months, then Open in Transactions.

**Result**: Open in Transactions is an outlined pill with an arrow, after everything else on the page; on a phone it fills the width and nothing scrolls sideways. An account with no rows doesn't show it (ACC-03). Transactions shows one month at a time, so the links open the period's To month. Step 1 opens Transactions on last month, the end of Last 3 Months, with Sandbox Card selected in Account, the address naming the month and the account, and only that account's rows, such as "38 rows in October 2026." Step 2 keeps the filter. Step 3 opens the same month with Sandbox Card, Spending and that category selected, and only those rows. Each category name in the list is a link, underlined, muted rows included, and on a phone too. The Other row isn't a link, because it isn't one category, but each category under it is, and a screen reader reads it as part of Other, such as "Other: Health". Step 4 opens that category's rows. The donut's slices aren't links. Step 5 opens the last month the account has rows in.

### ACC-31 Choose an account and a period quickly

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Select Sandbox Girokonto · Ending 3333 in the Account picker.
2. Before its page arrives, click Rename Account, then Cancel.
3. Still before it arrives, click This Month.
4. Once the page has settled, click Rename Account, then Cancel.
5. Go to `/accounts?account=` and Sandbox Card's ID. Click This Month and, before its page arrives, select Sandbox Girokonto.
6. Go to `/accounts?account=` and Sandbox Card's ID again. As soon as the picker shows, before the page has finished loading, select Sandbox Girokonto.

**Result**: while Girokonto's page is on its way, the picker already shows it, but Sandbox Card's figures still show, so step 2 offers to rename Sandbox Card. Step 3 opens Sandbox Girokonto for This Month: the picker, From, To, the lit shortcut, the address, the subtitle and the figures all agree, just as when that address is opened on its own. Step 4 offers to rename Sandbox Girokonto. Step 5 opens the same page as step 3. A page chosen first that arrives late changes nothing. In step 6, the page can't act on the choice yet, so once it has loaded the picker goes back to Sandbox Card, whose figures show. Selecting Sandbox Girokonto then opens it.

### ACC-32 Choose From and To quickly

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Select the month 4 months ago in From.
2. Before its page arrives, select the month 2 months ago in To.
3. Go to `/accounts`. Select the current month in From and, before its page arrives, the month 2 months ago in From.

**Result**: step 2 opens the range the two selects show, from 4 months ago to 2 months ago, and the selects, the address, the subtitle and the figures all agree. In step 3, the first choice is after To, so To moves up to the current month at once, before the page arrives. The second choice then opens 2 months ago to the current month, as the same choices do when each page arrives first.

### ACC-33 Go back and forward around quick choices

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Click This Month, and let its page arrive.
2. Select Sandbox Girokonto and, before its page arrives, use the browser's back button. Then use the forward button.
3. Go to `/accounts`. Select Sandbox Girokonto and, before its page arrives, click This Month. Once the page has settled, use the back button, then the forward button.

**Result**: in step 2, back opens Sandbox Card for Last 3 Months and the picker shows Sandbox Card again. It stays there when Girokonto's page would have arrived. Forward opens Sandbox Card for This Month. In step 3, back opens Sandbox Card for Last 3 Months, skipping the page that never opened, and forward opens Sandbox Girokonto for This Month. Each time the picker, From and To show the account and range of the page that's open.

### ACC-34 Use a shortcut as a link

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. On a desktop, select Sandbox Girokonto and, before its page arrives, Command-click This Month.
2. Go to `/accounts` and scroll down a little, so the shortcuts still show. Hover over Last 12 Months, then click it.

**Result**: step 1 opens Sandbox Girokonto for This Month in a new tab. The first tab doesn't change: it still waits for Sandbox Girokonto, then opens it for Last 3 Months. Step 2 opens Last 12 Months without moving the page, and in production mode at once, because the hover fetched it ahead. A phone has no Command key, so step 1 is for a desktop only. On Linux, where GitHub runs this flow, the key is Control.

### ACC-35 A quick choice whose page fails to load

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a connection that drops one request.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Select Sandbox Girokonto, and lose the request for its page.
2. Go to `/accounts?account=` and Sandbox Card's ID. Select Sandbox Girokonto and, before its page arrives, click This Month. Let the first page's reply arrive, then lose the request for This Month.

**Result**: the browser loads the chosen address itself, as a full page load. Step 1 settles on Sandbox Girokonto for Last 3 Months, and step 2 on Sandbox Girokonto for This Month. The picker, From, To, the address and the figures all agree.

### ACC-36 All Months, then another account and month quickly

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Click All Months, and let its page arrive.
2. Select Sandbox Girokonto and, before its page arrives, select the month 2 months ago in From. Repeat from `/accounts` with To in place of From.
3. Repeat from `/accounts` with Sandbox Commerzbank Savings, which has no rows, and From. Then select Sandbox Card.

**Result**: From and To keep Sandbox Card's first and last months until the other account's page arrives, because its own aren't known yet. Step 2 opens Sandbox Girokonto for the range the two selects show. Step 3 opens "No rows in Sandbox Commerzbank Savings" with Sandbox Card's last month as To in the address, and Sandbox Card then opens for that same range.

### ACC-37 Rename an account while another one's page loads

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Renames Sandbox Card, then puts its name back.
- **Start**: `/accounts`, on a slow connection.
- **Automated in**: `quickAccountChoices.spec.ts`.

1. Select Sandbox Girokonto and, before its page arrives, click Rename Account. Type Sandbox Card Renamed, then click Save.
2. Let the page arrive.
3. Select Sandbox Card Renamed, click Rename Account and put the name back.

**Result**: step 1 offers to rename Sandbox Card, whose figures show, and that's the account renamed. After step 2 the dialog is closed, the page shows Sandbox Girokonto under its own name, and the picker lists Sandbox Card Renamed. The picker, the address and the figures agree. Step 3 puts the name back.

## Adding accounts

The owner adds each bank account in the app: its type, a name and its last four digits. The type sets the statement format, currency and country, which import matches on, so only the name can change later. There's no way to delete an account.

These flows run as the second user, in this order, because each builds on the accounts the one before added. ACT-06 comes first. `addAccount.spec.ts` runs them at a desktop width, then runs ACT-01 to ACT-05 again at a phone width, adding a Chase Credit Card ending 5555 and a Chase Savings account ending 6666 of their own. ACT-07 adds a Chase Credit Card ending 7777, at a desktop width only. ACT-06 adds the first account once, so its phone check only looks at the page. The seed gives the second user US and Germany, so they skip the setup step; on an older seed they choose US and Germany at the start. CTY-01 walks the setup step itself, as the new owner.

### ACT-01 Add an account from Accounts

- **Session**: Second user, with at least one account.
- **Release**: Go-live.
- **Changes**: adds one account.
- **Start**: `/accounts`.
- **Automated in**: `addAccount.spec.ts`.

1. Click Add Account beside the Account picker. On a phone, open Accounts from the menu at the top left first.
2. Open Account Type.
3. Select Chase Credit Card, type a name and the last four digits 2222, then click Add Account.

**Result**: step 1 opens the Add Account dialog, which says import matches each statement by its type and last four digits, and that only the name can change later. Step 2 lists Chase Checking, Chase Savings, Chase Credit Card, Commerzbank Girokonto and Commerzbank Savings; in US-only mode, only the Chase types. Under Last Four Digits, a hint says where to find them: for Chase, the four digits after Chase in the file name, such as Chase1234_Activity; for Commerzbank, the end of the IBAN. Step 3 closes the dialog and opens the new account, selected in the picker as "Name · Ending 2222", with "No rows in" its name and Go to Import. Nothing asks for a currency or a country. On a phone, Add Account and Cancel are stacked and fill the dialog's width, and nothing scrolls sideways.

### ACT-02 First run: add your accounts

- **Session**: Second user, after ACT-06.
- **Release**: Go-live.
- **Changes**: adds one account.
- **Start**: `/setup/accounts`. Choosing countries on `/setup` leads here, as CTY-01 shows.
- **Automated in**: `addAccount.spec.ts`.

1. Look at the page.
2. Add a Chase Savings account with the last four digits 4444.
3. Click Continue.

**Result**: Add Your Accounts lists each account added so far, with its type and last four, such as "Chase Checking · Ending 1111", or says "No accounts added yet." Its link says Skip for Now while there are none, and Continue once there's one. Step 2 says the account was added, lists it and empties the form, keeping the type. A name typed for the next account before the reply stays, which the phone run checks. Step 3 opens the Overview. An owner who hasn't chosen countries is sent to `/setup` instead. On a phone, Add Account and Continue fill the card's width, and nothing scrolls sideways.

### ACT-03 Rename an account

- **Session**: Second user, after ACT-01.
- **Release**: Go-live.
- **Changes**: one account's name.
- **Start**: `/accounts`, showing the card from ACT-01.
- **Automated in**: `addAccount.spec.ts`.

1. Click Rename Account.
2. Clear the name and click Save.
3. Type a new name and click Save.
4. Reload.

**Result**: step 1 opens Rename Account with the current name, and says the type and last four digits stay the same. Step 2 says "Enter an account name." and saves nothing. Step 3 closes the dialog, and the picker shows the new name with the same last four. The reload keeps it. Import still matches the account's statements. On a phone, Save and Cancel are stacked and fill the dialog's width.

### ACT-04 An account that's already added

- **Session**: Second user, after ACT-06.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `addAccount.spec.ts`.

1. Click Add Account, select Chase Savings and type the last four digits 1111, which Chase Checking from ACT-06 has.
2. Click Add Account, then Cancel.

**Result**: step 1 says there's already a Chase checking or savings account with these last four digits, and to check them. The dialog stays open and nothing is saved, because checking and savings share one statement format. The same last four digits on a Chase Credit Card would be saved. After Cancel, the picker lists the same accounts. On a phone, the same: the phone run tries Chase Checking with 4444, which Chase Savings from ACT-02 has.

### ACT-05 Import after adding an account

- **Session**: Second user, after ACT-06.
- **Release**: Go-live.
- **Changes**: adds the file's rows.
- **Start**: `/import`, desktop width.
- **Automated in**: `addAccount.spec.ts`.

1. Import a synthetic Chase statement whose file name has last four digits no account has, such as Chase9999_Activity_20261031.csv.
2. Remove it, then import the synthetic Chase1111_Activity_20261031.csv.
3. Open Accounts and select the Chase Checking account ending 1111.

**Result**: step 1 says Budget Builder can't match the file to one account, that nothing was stored, and to add the account on Accounts with its last four digits, with Go to Accounts beside the message. Step 2 shows Import Finished. Step 3 shows the account's Spending by Category, not "No rows in". In a laptop window at phone width, and at 320 wide, Import from the menu shows the file picker, as IMP-06 does: the same file imports again, with its rows skipped, and nothing scrolls sideways. On a touch phone, Import from the menu says "Import Works on a Laptop", with no file picker, as IMP-05 does, and Go to Review Inbox opens the inbox.

### ACT-06 Add the first account

- **Session**: Second user, with no accounts.
- **Release**: Go-live.
- **Changes**: adds one account.
- **Start**: `/accounts`.
- **Automated in**: `addAccount.spec.ts`.

1. Look at the page.
2. Select Chase Checking, type a name and the last four digits 1111, then click Add Account.

**Result**: step 1 shows Add Your First Account in place of the page, with no Account picker. It says import matches each statement to its account by the last four digits, and has the Add Account form. Step 2 opens the new account, with "No rows in" its name, and the picker, Rename Account and Add Account at the top. On a phone, the form's Add Account fills its width, and nothing scrolls sideways.

### ACT-07 Leave the page while an account is added

- **Session**: Second user, after ACT-06.
- **Release**: Go-live.
- **Changes**: adds one account.
- **Start**: `/budget`.
- **Automated in**: `addAccount.spec.ts`.

1. Open Accounts from the sidebar, fill in Add Account and click Add Account, with the connection held.
2. Click the browser's Back button, then let the reply arrive.
3. Open Accounts.

**Result**: step 2 shows Budget and stays there. In step 3 the picker lists the new account, because its save had already been sent.

## Transactions

### TXN-01 Browse a month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, last month.

1. Look at the list.
2. Click Previous month, then Next month.

**Result**: the subtitle says how many rows are in the month. Rows are newest first, with Date, Description, Account, Type, Category and Amount, and an Edit button. A row that needs review shows Needs Review. A paired transfer shows Paired. A foreign purchase shows the amount charged with the original amount under it. Beside Edit is a checkbox, which TRP-11 uses. On a phone, rows are cards with the same facts.

### TXN-02 Filter a month

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, last month.

1. Type part of a merchant's name in Search this month.
2. Select one account in Account.
3. Select Spending in Type, then one category in the Category filter that appears.
4. Select Needs Review.
5. Click Previous month.
6. Type text no row has in the search box.
7. Click Clear Filters.

**Result**: each filter narrows the list, and the subtitle count follows. The Category filter shows only while Type is Spending. Steps 2 and 3 put the account, type and category in the address, as TXN-09 checks; the search, Needs Review and Show Hidden stay off it. The filters stay set in step 5, and the address keeps the account, type and category for the new month. Step 6 shows "No rows match these filters". Step 7 shows every row again, and the address names only the month.

### TXN-03 Give a row a category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's type and category.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. On a row that shows Needs Review, click Edit.
2. Edit Row shows the row's bank facts: Bank Text, Amount, Date, Account, Purpose, Bank Type and Bank Category.
3. Select Spending in Type and a category in Category, then click Save Row.
4. Reload the page.

**Result**: Edit Row closes. The row shows its category, not Needs Review, and the reload keeps it. Cancel in step 3 closes Edit Row and changes nothing. On a phone, Edit Row fills the screen.

### TXN-04 Move a row away from Spending

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's type and category.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. Edit a Spending row with a category.
2. Select Income in Type.
3. Click Save Row.

**Result**: in step 2, Category becomes unavailable. After saving, the row shows Income and no category.

### TXN-05 Label a row

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's label.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. Edit a row and type a label with spaces before and after it.
2. Click Save Row, then reload.

**Result**: the row shows the label first, trimmed, with the bank text under it. Its Edit button now names the label. Budget shows the same label when its category is opened.

### TXN-06 Hide a row and bring it back

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's hidden flag, set and then cleared.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. Edit a row, select Hide this row from totals, and click Save Row.
2. Select Show Hidden.
3. Edit the hidden row, clear Hide this row from totals, and click Save Row.

**Result**: after step 1, the row leaves the list and the count drops by one. Step 2 shows it again, marked Hidden. After step 3, it's back in the list and the count is as before.

### TXN-07 Break a transfer pair

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the types of both rows in one pair, and the pair itself.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. Edit a row that shows Paired.
2. Select Spending in Type.
3. Select Transfer again, then Spending again.
4. Click Save Row.

**Result**: in step 2, a warning says the change removes this row's pair, and names the other row's amount. Step 3 hides the warning, then shows it again. After saving, neither row shows Paired, and the other row shows Needs Review.

### TXN-08 A save that fails

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, last month.
- **Automated in**: `rowEdits.spec.ts`.

1. Edit a row and type a label.
2. Take the browser offline, then click Save Row.
3. Go back online, click Cancel, and reload.

**Result**: in step 2, Edit Row stays open and says the server can't be reached. After step 3, the label isn't there.

### TXN-09 Keep the filters in the address

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, last month.
- **Automated in**: `transactionFilters.spec.ts`.

1. Select Sandbox Card in Account, Spending in Type, then Groceries in Category.
2. Reload.
3. Click Previous month.
4. Go to the address with an account that isn't one, such as `&account=00000000-0000-4000-8000-000000000000`.
5. Go to the address with `type=spending` and a category that isn't one.
6. Go to the address with `type=income` and Groceries' category.

**Result**: each choice in step 1 changes the address at once, with no new page: `account`, then `type=spending`, then `category`. The choices replace the address rather than adding to the browser's history, so Back doesn't step through them. The reload in step 2 keeps all three, and every row shown is on Sandbox Card in Groceries. Step 3 keeps them for the month before. Step 4 shows every account, with All Accounts selected, as with no account in the address. Step 5 keeps Spending, with All Categories. Step 6 shows Income and no Category filter, because a category only applies to Spending.

### TXN-10 A row's new category counts on Rules

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's category.
- **Start**: `/rules`.

1. Note the current month's figure under Sorted Automatically, and its row count.
2. Open Transactions in the current month, edit a Spending row with a category, other than the Shopping row the seed set by hand, select another category, and click Save Row.
3. Open Rules from the sidebar.

**Result**: in step 3, with no reload, the current month counts the same number of rows, one fewer of them sorted, so the figure drops and Chosen by You rises.

## Review Inbox

### REV-01 The inbox opens on the largest group

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/review`.
- **Automated in**: `review.spec.ts`.

1. Look at the Merchants tab.

**Result**: the subtitle says how many rows are left. The tabs are Merchants, No Merchant, Possible Transfers, Possible Duplicates and Reimbursements, each with a count. The rows left don't count reimbursements. Groups are largest first, and the largest is open. Its Accept button is unavailable until a category is chosen. On a phone, the tabs sit two to a row with shorter names, and a group's rows are a list.

### REV-02 Accept a merchant group

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the type and category of every row in one group.
- **Start**: `/review`.
- **Automated in**: `review.spec.ts`.

1. Open a group other than the largest.
2. Select a category, then click Accept with its row count.
3. Reload.

**Result**: a notice says how many rows were saved. The group leaves the list, the next largest opens, and the rows-left count drops by the group's size. The reload keeps it. Those rows show their category on Transactions.

### REV-03 Change one row, then use the suggestion

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's category, then the rest of its group's.
- **Start**: `/review`.
- **Automated in**: `review.spec.ts`.

1. Open a group with several rows. Click Change on one row.
2. In the dialog, select a category and click Save Row.
3. Click Use beside the suggestion.
4. Click Accept.

**Result**: after step 2, a notice says the row from that date was saved, that row leaves the group and the group shows "Suggested:" with that category. The category field stays empty until step 3, which fills it in. A suggestion never applies itself. After step 4, the group leaves the list.

### REV-04 A group with redacted text

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the type and category of every row in that group.
- **Start**: `/review`.
- **Automated in**: `review.spec.ts`.

1. Open the group whose name holds [REDACTED].
2. Select a category and click Accept.

**Result**: the group says its text is redacted and asks for the rows to be checked before accepting. On a phone, this shows as a short line under the group's name. Accept saves the whole group.

### REV-05 Accept a group, then add a rule

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds one rule and sorts the rows it matches, then Undo removes both.
- **Start**: `/review`.
- **Automated in**: `ruleFromCorrection.spec.ts`.

1. Accept one PARCELPOINT group as Shopping.
2. The notice offers a rule so future imports do the same, with Add Rule... and Skip. Click Add Rule...
3. Add Rule shows the row's full text in Value, with a hint to shorten it so later purchases match. Shorten it to the shared part.
4. Select the box that also sorts the matching rows in review. Click Show Rows to see some of them.
5. Click Save Rule.
6. Click Undo.

**Result**: in step 4, the dialog says how many rows the rule would sort and from how many groups. After step 5, the notice says the rule was saved and how many more rows were sorted as Shopping, and those groups leave the inbox. After step 6, the notice says the rule was deleted and the rows are back in review. Rules doesn't list the rule.

### REV-06 Skip the rule

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one group's rows. No rule.
- **Start**: `/review`.
- **Automated in**: `ruleFromCorrection.spec.ts`.

1. Accept a group that offers a rule.
2. Click Skip.

**Result**: the notice says how many rows were saved, with no rule offer. Rules has no new rule.

### REV-07 An earlier rule already matches

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one rule added on Rules, and one group's rows.
- **Start**: `/rules`.
- **Automated in**: `ruleFromCorrection.spec.ts`.

1. Add a text rule that matches PARCELPOINT rows, with Spending and Shopping.
2. On the Review Inbox, accept a PARCELPOINT group and click Add Rule...
3. Click Edit Earlier Rule, then Save Rule.

**Result**: in step 2, the dialog says an earlier rule matches this row first, and Save Rule is unavailable. Step 3 opens Edit Rule with the earlier rule as stored. Saving adds no new rule.

### REV-08 Decide No Merchant rows one at a time

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's label, and another row's category.
- **Start**: `/review?section=no-merchant`.
- **Automated in**: `review.spec.ts`.

1. On the first row, type a label and click Save Row.
2. Reload.
3. On a row, select a category and click Save Row.

**Result**: each row shows its own bank facts and has its own Save Row. There's no Accept. After step 1, the row keeps its label and stays to be decided. After step 3, the row leaves the list and the rows-left count drops by one.

### REV-09 Mark possible transfers

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: pairs two rows as a transfer, twice, and gives a third row a type.
- **Start**: `/review?section=transfers`.
- **Automated in**: `review.spec.ts`.

1. On a Same Amount Within 3 Days match, both rows are already selected. Click Mark as Transfer.
2. On a Card Payment match with three rows, it asks to select the two rows that belong together. Select two, then click Mark as Transfer.
3. On another Card Payment match with three rows, use Set Type on one row and select Spending.

**Result**: step 1 says "The rows are marked as a transfer." and the match leaves the tab. In step 2, Mark as Transfer stays unavailable until two rows are selected, and the row left over waits under Merchants. In step 3, that row leaves the match and the two left show as a pair, already selected. Nothing is stored for the pair until Mark as Transfer.

### REV-10 Possible duplicates

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: hides one row, and clears the flag on another.
- **Start**: `/review?section=duplicates`.
- **Automated in**: `review.spec.ts`.

1. On one row, click Hide Row.
2. On another row, click Dismiss.
3. On Transactions, for that row's month, select Show Hidden.

**Result**: each row leaves the tab, and a reload keeps them gone. In step 3, the hidden row shows, marked Hidden. The dismissed row stays in every total.

### REV-11 Move between tabs

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/review`.
- **Automated in**: `screens.spec.ts` (each tab loads at both widths).

1. Click each tab in turn, then reload on Possible Duplicates.

**Result**: each tab shows its own list and marks itself as current. The address holds the tab, so the reload stays on Possible Duplicates. No tab scrolls sideways on a phone.

### REV-12 Review every row

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: decides every row in review: a type and category for each, transfers paired or given a type, each possible duplicate hidden or dismissed, and each reimbursement linked or given another type. Reseed after it.
- **Start**: `/review`.

1. On Merchants, accept each group. Where a rule is offered, add one with the box that sorts the matching rows selected, so they leave too, or click Skip.
2. When only No Merchant rows are left, Merchants says "All merchants are reviewed." Decide each No Merchant row with Save Row.
3. On Possible Transfers, mark each match as a transfer, or use Set Type on its rows.
4. On Possible Duplicates, hide or dismiss each row.
5. On Reimbursements, choose a payment for each row, or change its type to Income.
6. Reload.

**Result**: after the last decision, the inbox shows "All rows are reviewed" with "New rows appear here after your next import." The subtitle says "Nothing left to review.", and the tabs are gone. The reload keeps it. Budget and the Overview say "No rows need review." with no link. Run it as one of the last fake-owner flows, since every review flow after it finds nothing to review.

### REV-13 Change one row, and the group keeps its place

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one group's rows, then one row of another group.
- **Start**: `/review`.
- **Automated in**: `reviewGroupEdits.spec.ts`.

1. Accept a small group, so the notice says how many rows were saved. Click Skip if it offers a rule.
2. Open a group that has the same count as the group below it.
3. Click Change on one row, select Personal in Type, and click Save Row.
4. Close the group.

**Result**: after step 3, the notice says the row from that date was saved, and no earlier count stays on screen. The group shows one row fewer, and stays open where it was, though the group below it is now larger. After step 4, the list is largest first again, so the group moves below the larger one. A rule sort's Undo goes once a row is saved this way.

### REV-14 Label every row in a group

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the label of every row in one group, and of one of its rows before that.
- **Start**: `/review`.
- **Automated in**: `reviewGroupEdits.spec.ts`.

1. Open a group. Click Change on one row, type a label, and click Save Row.
2. Click Change All, beside Accept.
3. Leave Label blank, then type a label.
4. Click Save Label.
5. On Transactions, look at the group's rows in each month.

**Result**: step 2 opens Label All Rows, with the group's bank text and row count. In step 3, a blank label says saving clears the label on every row, and the button reads Clear Labels. With a label typed, it says 1 row already has a different label and that saving replaces it. After step 4, the notice says how many rows got the label. The group stays open in its place with the same count, because its rows stay in review, and each row shows the label with its bank text under it. In step 5, every row of the group shows the label and Needs Review. On a phone, Change All sits beside Accept and the dialog fills the screen.

## Import

### IMP-01 Import statements

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds the new rows from the files, and any exchange rates they need.
- **Start**: `/import`, desktop width.
- **Automated in**: `ratesStandIn.spec.ts` (a Commerzbank file from before the seed).

1. Click Choose Files and pick synthetic CSV statements for several accounts, Chase and Commerzbank.
2. The files are listed with their sizes, and a line shows the total against the 1 MB limit.
3. Click Import.
4. Click Go to Review Inbox.

**Result**: step 3 shows Import Finished, how many files were imported, and that nothing was overwritten. It counts New, Skipped, Possible Duplicates and Ignored Pending rows. Step 4 opens the Review Inbox with any new rows that need a decision.

A Commerzbank file dated inside the seeded months uses saved rates. One dated outside them, such as the `leap-day` file from `sandbox:weird`, asks for rates. In the sandbox, a stand-in on the machine answers, with the seed's made-up rate of 1.08 USD per EUR, so the run never reaches the real rates service and gets the same rates every time. On Transactions for February of that year, the file's Muster Schalttag Markt row shows -$13.93 over -€12.90.

### IMP-02 Import the same files again

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: Import Finished, after IMP-01.

1. Click Import More Files.
2. Pick the same files and click Import.

**Result**: Import Finished shows 0 New, and every row counted as Skipped. Transactions has no extra rows.

### IMP-03 Change the chosen files

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`, desktop width.

1. Choose two files. Choose one of them again.
2. Remove one file with its remove button.
3. Remove the other.

**Result**: a file chosen twice is listed once. Each removal drops it from the list and the total. With no files, Import is unavailable.

### IMP-04 A file that can't be imported

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`, desktop width.

1. Choose one good statement and one CSV that isn't a bank statement.
2. Click Import.
3. Choose files that add up to more than 1 MB, then click Import.

**Result**: step 2 says the second file isn't a format Budget Builder can read, that nothing was stored, and to export a CSV from Chase or Commerzbank. The good file isn't stored either. Step 3 says how big the upload is, that the limit is 1 MB and that nothing was sent.

### IMP-05 Import on a touch phone

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`, on a touch-only phone, where the main pointer is a finger.
- **Automated in**: `addAccount.spec.ts` and `countriesUsOnly.spec.ts`, as ACT-05 and CTY-07 on a touch phone. Both skip, and say so in the report, where the sandbox browser can't emulate a touch-only phone. On GitHub, a skip fails the check.

1. Look at the screen.
2. Click Go to Review Inbox.

**Result**: the screen says "Import Works on a Laptop", with no file picker. Step 2 opens the Review Inbox. Import decides by the pointer, not the width: a phone that's wider than 768, such as one turned sideways, and a tablet, say the same.

### IMP-06 Import in a narrow laptop window

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds the file's rows, as IMP-01 does.
- **Start**: `/import`, with a mouse or trackpad, in a window at phone width, then 320 wide.
- **Automated in**: `addAccount.spec.ts` and `countriesUsOnly.spec.ts`, as ACT-05 and CTY-07 in a narrow laptop window.

1. Look at the screen at phone width, then at 320 wide.
2. Choose a synthetic CSV statement.
3. Click Import.

**Result**: at both widths the screen shows the file picker, as on a desktop, and no "Import Works on a Laptop". Step 2 lists the file with its size. Step 3 shows Import Finished. Nothing scrolls sideways at any step.

### IMP-07 A hidden row isn't paired

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds five rows in a month before the seed's, hides two, and makes one a Transfer.
- **Start**: `/import`, desktop width.
- **Automated in**: `hiddenPairs.spec.ts`.

1. Import a synthetic checking statement with one transfer to savings, and one payment entered twice.
2. On Transactions, for that month, hide the transfer and one of the two payments.
3. Import a savings statement and a card statement with the other side of each.
4. On Transactions, for the same month, select Show Hidden.

**Result**: the savings row shows Needs Review, because its only other side is hidden. The card's payment and the payment that isn't hidden both show Paired. Neither hidden row shows Paired. On a phone, the rows are cards with the same facts, and nothing scrolls sideways.

## Rules

### RUL-01 Read the rules

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/rules`.

1. Look at the screen.

**Result**: the subtitle says rules apply to future imports. ID Rules comes first and says "No ID rules yet." Text Rules lists the seeded rules top to bottom, each with Match, Value and what it Gives. Sorted Automatically comes last, as in RUL-07. On a phone, each rule is a card.

### RUL-02 Add a rule

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds one rule.
- **Start**: `/rules`.

1. Click Add Rule.
2. Leave Value empty and click Save Rule.
3. Select Starts With in Match, type a value, select Spending in Type and a category, and click Save Rule.

**Result**: step 2 says "Enter a value." and saves nothing. Step 3 closes the dialog and lists the rule last in Text Rules, with its type and category. Category shows only while Type is Spending.

### RUL-03 Edit a rule

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one rule's value, type or category.
- **Start**: `/rules`.

1. Click Edit on a rule.
2. Change its value and click Save Rule.

**Result**: Edit Rule opens with the rule as stored. After saving, the list shows the change, and a reload keeps it.

### RUL-04 Reorder rules

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the order of two rules.
- **Start**: `/rules`.

1. Click the down arrow on the first text rule.
2. Reload.

**Result**: the rule moves one place down, and the reload keeps the order. The first rule's up arrow and the last rule's down arrow are unavailable.

### RUL-05 Delete a rule

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: removes one rule.
- **Start**: `/rules`.

1. Click the delete button on a rule.
2. Click Cancel. Then click the delete button again, and click Delete Rule.

**Result**: the dialog says future imports won't use this rule and rows it already sorted don't change. Cancel keeps the rule. Delete Rule removes it from the list. Rows it sorted keep their type and category on Transactions.

### RUL-06 Rules with none yet

- **Session**: Second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/rules`.

1. Look at the screen.

**Result**: a panel says "No Rules Yet", with Add Rule. Under it, Sorted Automatically says "Nothing to count yet" and "No Spending rows from the last 12 months have a category. The share shows here once they do.", with no table: none of the fake owner's rows count.

### RUL-07 Read Sorted Automatically

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/rules`.
- **Automated in**: `rulesShare.spec.ts`.

1. Scroll to the end of the screen.

**Result**: Sorted Automatically is last, after Text Rules, and always open. It shows the current month's name, the share of its categorized Spending rows sorted automatically as a percentage, and "N of N rows so far". Until one of the month's rows has a category, as on the first day of a month, it says "Nothing to count yet" instead, and the flow adds a row of today to see the share. A bar splits the share into Rule, Past Category and Bank Type, and four keys give each part and Chosen by You a percentage. Last 12 Months lists the current month, tagged "so far", and the 11 before it, newest first, each with Sorted, its own bar, Rule, Past Category, Bank Type and Rows Counted. A month with no categorized Spending rows says "Nothing to count. No Spending rows have a category." and shows no percentage. The screen never says "history". On a phone, the keys are two by two, and the months are a list: each month with its row count and share, its bar, then its parts as text. Nothing scrolls sideways.

## Settings

### SET-01 Add a category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds one category.
- **Start**: `/settings`.

1. Click Add Category with New Category empty.
2. Type the name of a category that exists and click Add Category.
3. Type a new name and click Add Category.

**Result**: step 1 says "Enter a category name." Step 2 says the name is taken. Neither saves. Step 3 empties the field and lists the category last. It shows on Budget too.

### SET-02 Rename a category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one category's name.
- **Start**: `/settings`.

1. Click Rename on a category. On a phone, it's the pencil button.
2. Press Escape.
3. Click Rename again, type a new name and click Save.

**Result**: Escape leaves the old name. After Save, the new name shows here and on Budget, Transactions and the Review Inbox.

### SET-03 Reorder categories

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the order of two categories.
- **Start**: `/settings`.

1. Click the down arrow on the first category.
2. Open Budget.

**Result**: the category moves one place down here and on Budget. The first category's up arrow and the last category's down arrow are unavailable.

### SET-04 Delete a category

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds two categories that then can't be deleted, each with a budget amount for the current month, one US and one German. Switches the owner's countries to US Only and back. Adds an unused category and removes it.
- **Start**: `/settings`.
- **Automated in**: `categoryDelete.spec.ts` for steps 1 to 3, and `lateReplies.spec.ts` for step 4.

1. Click the delete button on Health, which has rows and a rule and no budget amount.
2. Add a category. On Budget, US view, save an amount for it, then clear the amount and save again. On Settings, click its delete button.
3. Add another category and save an amount for it in the Germany view. Switch to US Only, then click its delete button. Switch back.
4. Add a new category, then click its delete button.

**Result**: step 1 says the category can't be deleted, how many transactions and rules it has, and to change those first. When a split part uses it, it counts those too, as SPL-07 checks. Step 2 says "This category can't be deleted because it's been used in a budget. Budgets keep every category they've used, even at 0.00. You can rename it instead." A category with rows, rules and a budget amount says the same. Step 3 says the same too, and nothing on the screen but the switch button names Germany. Nothing is deleted in steps 1 to 3. Step 4 says the category was deleted, and it leaves the list.

### SET-05 Base currency

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/settings`.

1. Look at Base Currency.

**Result**: it shows USD, with no way to change it. On a phone, it comes first.

### SET-06 Back up all data

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing stored. Downloads one file.
- **Start**: `/settings`. On a phone, open it from the menu at the top left.
- **Automated in**: `backup.spec.ts`.

1. Look at Data, the last section.
2. Click Back Up.
3. Open the zip.

**Result**: Data holds one card, Backup, which says what the file holds and to keep it in a folder that isn't synced. Step 2 downloads one zip named by the date and time in UTC, such as `budget-builder-backup-2026-12-24-0815-utc.zip`. The page scrolls to a message at the top, "Backup made. Look for the file in your downloads, then move it to a folder that isn't synced." The zip holds a CSV for each of the seven tables and `data.json`, each with every stored row. The CSVs show amounts as decimals beside their currency. The browser only reads from the database, and sends nothing anywhere else. On a phone, Back Up fills the card's width, and nothing scrolls sideways.

### SET-07 A backup that comes back short

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing stored. Step 3 downloads one file.
- **Start**: `/settings`. On a phone, open it from the menu at the top left.
- **Automated in**: `backup.spec.ts`, which drops one row from the database's reply.

1. Click Back Up with the reply for transactions held.
2. Let a reply through with a row missing.
3. Click Back Up again, with nothing held.

**Result**: in step 1 the button says "Backing Up..." and is unavailable. Step 2 says "The transactions table came back incomplete, so no file was made. Try the backup again." at the top, scrolled into view, and nothing downloads. Step 3 downloads the file, as in SET-06.

### SET-08 A change during a backup

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the order of two categories. The automated flow puts it back. Step 4 downloads one file.
- **Start**: `/settings`, in two tabs. On a phone, open it from the menu at the top left.
- **Automated in**: `backup.spec.ts`.

1. In the first tab, click Back Up, with the second read of the categories held.
2. In the second tab, click the down arrow on Groceries.
3. Let the read through.
4. In the first tab, click Back Up again.

**Result**: a backup reads everything twice, so step 3 says "Something changed while the backup was being made, so no file was made. Try the backup again." at the top, scrolled into view, and nothing downloads. Step 4 downloads the file, with Groceries in its new place.

### SET-09 A backup when the app and its database are out of step

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing stored. Step 3 downloads one file.
- **Start**: `/settings`. On a phone, open it from the menu at the top left.
- **Automated in**: `backup.spec.ts`, which changes the columns in the database's reply.

1. Click Back Up when the database has a column the app doesn't know, as between a migration and its deployment.
2. Click Back Up when the database is missing a column the app knows.
3. Click Back Up when the two are in step.

**Result**: step 1 says "The app is older than its database, so no file was made. Update the app, then try the backup again." at the top, scrolled into view. Step 2 says "The app is newer than its database, so no file was made. Run the new migrations, then try the backup again." Neither downloads anything. Step 3 downloads the file, as in SET-06.

### SET-10 Read the savings balances

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the rows and entered balances of OVR-06, and the owner's countries, all put back.
- **Start**: `/settings`, with nothing entered.
- **Automated in**: `savingsEntries.spec.ts`.

1. Look at Savings Balances, after Base Currency and before Data.
2. Put the balances and rows of OVR-06 into the database, and an entry from five months earlier, then reload the page.
3. Change to US Only, then open Settings again.

**Result**: in step 1 the section says that Commerzbank files have no balance, so enter one for a date. Sandbox Savings, "Ending 4444 · USD", shows the bank's newest balance and "From the bank" with its date. Sandbox Commerzbank Savings, "Ending 5555 · EUR", says "No balance yet" and "Enter the balance from your banking app for any recent date." In step 2 it shows €9,662.40, "From your entry on Oct 10, plus 2 rows" with last month's date, and both entries under Balances You Entered, newest first, each with Edit and Delete. Each account has Enter Balance. In step 3 only Sandbox Savings is listed, and nothing in the section names Germany, Commerzbank or euros. On a phone, the heading is above the card, and each entry's amount is under its date. Nothing scrolls sideways.

### SET-11 Enter, replace, correct and delete a balance

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the rows and entered balances of OVR-06 and SET-10, and one balance made on the screen. All of it is taken out again.
- **Start**: `/settings`, with last month's entry on the 10th and an older one.
- **Automated in**: `savingsEntries.spec.ts`.

1. Click Enter Balance on Sandbox Commerzbank Savings. Pick a day after today, type an amount and click Save Balance.
2. Pick the 20th of last month in its place, type 9,700.00 and click Save Balance.
3. Click Enter Balance again, pick the same day, type 9710.5 and click Replace Balance.
4. Click Edit on the new entry. Pick the 10th and click Save, then pick the 21st, type 9720 and click Save. Look at Correct Balance and click Save Correction.
5. Open the Overview in Germany for last month.
6. Back on Settings, click Delete on the entry, then Cancel. Tab to it, press Enter, and press Enter on Delete Balance.

**Result**: the dialog in step 1 says to import the latest statement first, and that a balance for today counts as the one at the end of the day. On a phone, Amount opens the full keyboard, which has a minus sign. Step 1 says beside the date "That date is after today. Enter today or an earlier date." and stores nothing. In step 2 that goes as the date changes, and after it a message in the section says the balance is saved, and the account shows it as today's. In step 3 the dialog says the day already has a balance of €9,700.00 and that saving replaces it, before it does, and the message after names both amounts. In step 4 the keyboard is in Date, and the 10th is refused beside the date, because it has a balance. Correct Balance shows the old day and amount beside the new ones, and the message says what changed. Step 5 shows €9,720.00, dated the 21st. The question in step 6 names the balance and the entry that takes over, Cancel deletes nothing, and after the delete the account shows what it did before step 1, with the keyboard on the message. On a phone, Edit is a pencil. Nothing scrolls sideways.

### SET-12 A balance that changed elsewhere

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: as SET-11, and the account's savings marker, which is put back.
- **Start**: `/settings`, with last month's entry on the 10th and an older one.
- **Automated in**: `savingsEntries.spec.ts`, at desktop width.

1. Click Delete on the entry. Change its amount in another tab, then click Delete Balance.
2. Enter a balance for the 20th, and lose the reply. Click Save Balance again.
3. Click Edit on the older entry, type 9100 and click Save. Delete that entry in another tab, then click Save Correction.
4. Fill in Enter Balance. Take the account's savings marker away in another tab, then click Save Balance.

**Result**: step 1 says that nothing was deleted, because the balance has changed, and the question now holds the new amount. After step 2 the balance is stored once. In steps 3 and 4 nothing is stored. The dialog closes with the entry or the account it was about, and the section says that nothing was saved, and why.

## Countries

An owner budgets in the US alone or in the US and Germany, and chooses once, at first log in. US Only hides every trace of Germany and deletes nothing. The fake owner has chosen US and Germany, so every flow above runs as before.

### CTY-01 Choose countries at first log in

- **Session**: New owner, logged out at the start.
- **Release**: Go-live.
- **Changes**: the new owner's countries. Reseed to see the step again.
- **Start**: `/login`.
- **Automated in**: `countriesSetup.spec.ts`.

1. Log in with the new owner's email, password and code.
2. Go to `/budget`.
3. Click US Only, then Continue.
4. Open Account Type, then click Skip for Now.
5. Go to `/setup`.

**Result**: step 1 opens Choose Your Countries at `/setup`, not the Overview, with "Where are your bank accounts? You can change this later in Settings." It offers US Only, "Chase accounts and one budget in USD.", and US and Germany, "Chase and Commerzbank accounts, a budget in USD and one in EUR, and a Combined view in USD.", as glass tiles. Neither is chosen, and Continue is unavailable. Step 2 stays on `/setup`: no screen opens before the choice. In step 3, the chosen tile lights and shows a check, and Continue opens Add Your Accounts, as in ACT-02. In step 4, Account Type offers Chase Checking, Chase Savings and Chase Credit Card alone, nothing on the page names Germany or Commerzbank, and Skip for Now opens the Overview with no view switcher. Step 5 opens the Overview: the step is asked once. Log Out on the step opens Log In. On a phone, the tiles and Continue fill the width, Add Your Accounts' Add Account and Skip for Now fill the card's width, nothing scrolls sideways, and the Overview's menu at the top left names no country. The step is asked once, so the flow checks each page at both widths as it comes.

### CTY-02 The Overview with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `countriesUsOnly.spec.ts`.

1. Look at the current month.
2. Go to `/?view=germany`, then `/?view=combined`.

**Result**: the Overview shows the US figures in USD, as OVR-01 does, with the month control and no US, Germany and Combined switcher. Step 2 shows the US view, as an address with no view does. No screen text names Germany, Commerzbank, the Combined view or EUR. On a phone, the menu at the top left lists the same ten screens and names no country either, and nothing scrolls sideways.

### CTY-03 Budget with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: adds the budget amounts for next month.
- **Start**: `/budget`.
- **Automated in**: `countriesUsOnly.spec.ts`, and `budgetSaves.spec.ts` for step 3, at desktop width.

1. Look at the current month.
2. Go to `/budget?view=germany`, then `/budget?view=combined`.
3. Open next month in two windows and copy the amounts in the second. In the first, still blank, enter an amount for Dining and click Save Budget. While it saves, enter an amount for Gas. When it's done, save again and reload.

**Result**: Budget shows the US budget in USD, which can be edited and saved as in BUD-02, with the month control and no view switcher. Step 2 shows the US budget too. There's no panel about a missing EUR rate. Step 3 keeps every copied amount and stores Dining and Gas, as in BUD-08 and BUD-09. On a phone, the same, with the menu as in CTY-02.

### CTY-04 Accounts with US Only

- **Session**: US Only owner, then Fake owner in CTY-09.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `countriesUsOnly.spec.ts`, and `countriesSwitch.spec.ts` for the German account.

1. Open the Account picker.
2. Go to `/accounts` with an account that isn't one in the address.

**Result**: step 1 lists Sandbox Card, Sandbox Checking and Sandbox Savings, and no German account. Step 2 opens Sandbox Card, the first by name. A German account in the address, or remembered in the `last-account` cookie, opens Sandbox Card in the same way. Add Account offers the Chase types alone. On a phone, Accounts opens from the menu at the top left, the dialog's buttons fill its width, and nothing scrolls sideways.

### CTY-05 Transactions with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, last month.
- **Automated in**: `countriesUsOnly.spec.ts`.

1. Look at the list and open the Account filter.

**Result**: the list holds rows on the three Chase accounts alone, and the Account filter offers All Accounts and those three. The checking account's foreign purchase still shows the euro amount the bank recorded under its USD amount, as TXN-01 does: a Chase card used abroad isn't a German account. On a phone, the rows are cards with the same facts, the euro amount included, and nothing scrolls sideways.

### CTY-06 The Review Inbox, Rules, Trips and Recurring with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/review`.
- **Automated in**: `countriesUsOnly.spec.ts`.

1. Click each tab in turn.
2. Open Rules, Trips, then Recurring.
3. Go to `/recurring?view=germany`.

**Result**: every tab, Rules, Trips and Recurring show Chase rows alone, and no screen text names Germany. Recurring has its charges in USD and no view switcher, in step 3 too, and nothing on it is in euros. For an owner who switched to US Only with German rows still in review, those rows don't count in the rows left, and a rule added from the inbox never sorts them. On a phone, the same, and nothing scrolls sideways.

### CTY-07 Import a Commerzbank file with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`, desktop width.
- **Automated in**: `countriesUsOnly.spec.ts`.

1. Look at the subtitle.
2. Choose a synthetic Commerzbank CSV and click Import.

**Result**: the subtitle says "Add Chase CSV files. Rows already stored are skipped, and the files aren't kept." Step 2 says the file "is a Commerzbank statement, and German accounts are off. Nothing was stored. To import it, switch to US and Germany under Countries in Settings, then import the file again." Nothing is stored, whether or not the owner has a German account. Chase files import as in IMP-01. A file that isn't a statement asks for a CSV from Chase alone. In a laptop window at phone width, Import from the menu shows the file picker and the same subtitle, as IMP-06 does. On a touch phone, Import from the menu says "Import Works on a Laptop" with no file picker, as IMP-05 does, and names no bank.

### CTY-08 Settings with US Only

- **Session**: US Only owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/settings`.
- **Automated in**: `countriesUsOnly.spec.ts`.

1. Look at the subtitle, Countries, Base Currency and Savings Balances.

**Result**: the subtitle says "Categories group spending in the US budget." Countries shows US Only, "Chase accounts and one budget in USD.", and a Switch to US and Germany... button, the one place the screen names Germany. Base Currency says "Every budget and amount uses this currency." Savings Balances says "Chase files have a balance, so enter one only to correct it. The newer of the two is used, and yours if they're from the same day.", and lists Sandbox Savings alone. With US and Germany, Countries shows US and Germany and a Switch to US Only... button, and the subtitle and Base Currency read as in SET-05. On a phone, Settings opens from the menu at the top left, the switch button fills the Countries card's width, and nothing scrolls sideways.

### CTY-09 Switch countries in Settings

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the owner's countries, switched to US Only and back. Run it before any flow that needs US and Germany, or switch back by hand.
- **Start**: `/accounts`.
- **Automated in**: `countriesSwitch.spec.ts`.

1. Select Sandbox Girokonto · Ending 3333 in the Account picker.
2. On Settings, click Switch to US Only..., then Cancel.
3. Click Switch to US Only... again, then Switch to US Only.
4. Open Accounts, then `/accounts` with the Girokonto's ID in the address, then `/budget?view=germany`, Transactions and `/setup/accounts`.
5. On Settings, click Switch to US and Germany..., then Switch to US and Germany.
6. Open `/accounts` with the Girokonto's ID in the address, then Budget and `/setup/accounts`.

**Result**: step 2's dialog, Switch to US Only, says every screen hides the Germany budget, the Combined view, and Commerzbank accounts with their rows, that nothing is deleted, and that switching back shows them all again. Cancel changes nothing. Step 3 says "Switched to US Only." and Countries shows US Only. In step 4, Accounts opens Sandbox Card, though the cookie remembers the Girokonto, which makes Sandbox Card the account viewed last, and the picker has no German account; the address with the Girokonto opens Sandbox Card too; Budget shows the US view with no switcher; Transactions has no German account or row; and Add Your Accounts lists the Chase accounts alone. Step 5's dialog says the Germany budget, the Combined view and any Commerzbank accounts with their rows show again, and that nothing was deleted while they were hidden. In step 6, Accounts opens the Girokonto with its rows in EUR, Budget has its US, Germany and Combined switcher, and Add Your Accounts lists the Girokonto again: nothing was deleted. On a phone, both dialogs stack their buttons to fill the width, Switch on top, step 4 opens Accounts from the menu at the top left, and nothing scrolls sideways. The flow runs at a desktop width, then again at a phone width.

### CTY-10 Sorted Automatically with US Only

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one German row's type and category, and the owner's countries, switched to US Only and back.
- **Start**: `/rules`.
- **Automated in**: `rulesShare.spec.ts`.

1. Note last month's Rows Counted under Last 12 Months.
2. On Transactions, last month, choose Sandbox Girokonto in the Account filter, edit a row in Needs Review, select Spending and Groceries, and click Save Row. Open Rules.
3. On Settings, switch to US Only. Open Rules.
4. On Settings, switch to US and Germany. Open Rules.

**Result**: step 2 counts one row more, because the seed's German rows all start in review. Step 3 leaves out every row on a German account, as Transactions does. Step 4 shows step 2's count again: nothing was deleted.

## Slow and failed saves

What a save does to the form that sent it while it runs, and when its reply is late or never comes. `lateReplies.spec.ts`, `lostReplies.spec.ts` and `behindTheMenu.spec.ts` hold each save in the browser, because the sandbox answers too fast to act in between.

### LATE-01 A dialog that's saving

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: in turn, Add Account and Rename Account on `/accounts`, Switch to US Only on `/settings`, Edit Row on `/transactions`, Change All on `/review`, and Add Rule, Edit and delete on `/rules`.
- **Automated in**: `lateReplies.spec.ts`.

1. Open the dialog, change a field if it has one, and save with the connection held.
2. Try Cancel, Escape, a click outside the dialog, every field, and the link to another month under Paid Back if it has one.
3. Let the save fail.
4. Click Cancel, then open the dialog again.

**Result**: in step 2, nothing closes the dialog, nothing in it can be changed, and the link leads nowhere. The save button reads "Saving...", "Adding..." or "Deleting...". On a phone, Close is unavailable too. Step 3 says the server can't be reached in the dialog that sent the save, keeps what was typed, and makes Cancel and the fields available again. Focus goes back to the field the save was sent from. In step 4 the dialog opens with no message, and with what's stored, not what was typed.

### LATE-02 A save with no answer

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`.
- **Automated in**: `lateReplies.spec.ts`.

1. Click Rename Account, then Save, with the connection held.
2. Wait 30 seconds.
3. Click Cancel, open Rename Account again and type a name.
4. Let the reply arrive.

**Result**: step 2 says "The server hasn't answered, so this change may still be saved. Reload the page to check.", with a Reload button, and the dialog can be used and closed again. The dialog in step 3 has no message. In step 4 it stays open and keeps the typed name.

### LATE-03 A merchant group accepted while another is open

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the type and category of every row in two groups.
- **Start**: `/review`.
- **Automated in**: `lateReplies.spec.ts`.

1. Choose a category for a group and click Accept, with the connection held.
2. Open another group and choose a category there.
3. Let the reply arrive.
4. Do the same with a save that fails.
5. Do the same again, but in step 2 open Change on one of the other group's rows and start typing a label.
6. On a phone, open Change on one of the other group's rows, let the accept fail behind it, then click Save Row. Do it again with Cancel.

**Result**: in step 3 the notice says the rows were saved and has focus, and the other group stays open with its category. In step 4 the notice starts with the refused group's name, the group is back in the list, and the other one stays open with its category. In step 5 the notice shows behind the dialog, and typing goes on where it was. In step 6 the page shows the refused group's message once the dialog closes, not that the row was saved. The next row saved replaces it.

### LATE-04 A category rename that's saving

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/settings`.
- **Automated in**: `lateReplies.spec.ts`.

1. Click Rename on a category, type a name and press Enter, with the connection held.
2. Try Cancel, Escape, the field, and Rename on another category.
3. Let the save fail.

**Result**: in step 2 the field stays open and can't be changed, and no other category can be renamed. Step 3 shows the message under the field that sent it, with the typed name and focus still there, and every Rename button is available again.

### LATE-05 The next category typed while one is added

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds two categories, then deletes them.
- **Start**: `/settings`.
- **Automated in**: `lateReplies.spec.ts`.

1. Type a name and click Add Category, with the connection held.
2. Type another name, then let the reply arrive.
3. Add a third name and leave the field alone.
4. Delete the first and the third category, one at a time.

**Result**: in step 2 the first category is listed and the field keeps the second name. In step 3 the field empties. In step 4 each notice has focus, because the owner hasn't gone on to a text field since the click. ACT-02 checks the same on Add Your Accounts.

### LATE-06 Saving again after a save with no answer

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/accounts`, then `/settings`.
- **Automated in**: `lostReplies.spec.ts`.

1. Click Rename Account, then Save, with the connection held. Wait 30 seconds and click Cancel.
2. Open Rename Account again, type a name and click Save.
3. Click Cancel. Do step 2 again, and click Reload.
4. Do steps 1 and 2 again, and let the first reply arrive. Click Save.
5. Do step 1 again, open Settings from the sidebar, and rename a category.
6. On Settings, do step 1 with a category's rename. Then add a category, and delete one.

**Result**: step 2 says at once "This change wasn't saved, because the server hasn't answered an earlier one. Reload the page, then try again.", with a Reload button. Nothing is sent, and the typed name stays. In step 3 the dialog closes, and after Reload a save works. In step 4 the save works with no reload. In step 5 the rename is saved, because only the page with the lost save stops. In step 6 both say the same as step 2, Add Category under its field and the delete in the page's notice, and nothing is sent.

### LATE-07 The same rule saved twice

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds one rule, then deletes it.
- **Start**: `/rules`.
- **Automated in**: `lostReplies.spec.ts`.

1. Click Add Rule, type a value and click Save Rule. Let the rule be saved, but lose the reply.
2. Click Save Rule again.
3. Click Cancel and reload.

**Result**: step 1 says the server can't be reached. Step 2 says "This rule already exists, so it wasn't added again." In step 3 the rule is listed once.

### LATE-08 A row edited again before a late reply

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: one row's label and category, then puts them back.
- **Start**: `/transactions`, last month.
- **Automated in**: `lostReplies.spec.ts`.

1. Edit a row, type a label and click Save Row, with the connection held. Wait 30 seconds and click Cancel.
2. Edit the same row again, then let the reply arrive.
3. Select another category, click Save Row and reload.
4. Do step 1 again on a row with no label, but don't click Cancel. Let the reply arrive, clear the label, click Save Row and reload.

**Result**: in step 2 the dialog shows the row as it was, and the list behind it shows the label. After step 3 the row has the new category and the label. After step 4 it has no label.

### LATE-09 A failure behind the Countries dialog

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the countries, then switches them back.
- **Start**: `/settings`.
- **Automated in**: `lateReplies.spec.ts`.

1. Delete a category that's in use, with the connection held.
2. Click Switch to US Only..., and let the reply arrive.
3. Click Switch to US Only.
4. Switch back to US and Germany.

**Result**: after step 3 Countries shows US Only, and the notice still says why the category can't be deleted, with focus, so a phone scrolls to it. Step 4 says "Switched to US and Germany."

### LATE-10 A failure behind the phone's menu

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: the category of one row each time. Adds one rule and sorts the rows it matches, then Undo removes both.
- **Start**: `/review`, then `/settings`, phone width.
- **Automated in**: `behindTheMenu.spec.ts`.

1. Accept a PARCELPOINT group, then add a rule that sorts the matching rows, as in REV-05.
2. Click Undo with the connection held, open the menu at the top left, and let the save fail.
3. Close the menu, then click Undo again.
4. Do the same with Sort the Rest, after a rule that was saved without sorting its rows.
5. On Settings, delete a category with the connection held. Open the menu, let the save fail, and close the menu.

**Result**: once the menu closes in step 3, the notice says the server can't be reached, with Undo still beside it. After Undo works, the notice says the rule was deleted and the rows are back in review, and the failure is gone. In step 4 the notice says how many more rows were sorted, and Sort the Rest is gone. In step 5 the notice says the server can't be reached, in view and with focus.

### LATE-11 The next category typed while one is deleted

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: adds one category, then deletes it.
- **Start**: `/settings`.
- **Automated in**: `lateReplies.spec.ts`.

1. Add a category, then click its Delete, with the connection held.
2. Start typing another name in New Category, let the reply arrive, and type on.

**Result**: the notice says the category was deleted, and the field has everything that was typed. The notice takes focus only when the owner hasn't gone on to a text field since the click, as in LATE-05. A failure always takes it, as in BUD-09.

### LATE-12 An edit taken back after its reply was lost

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, last month.
- **Automated in**: `lostReplies.spec.ts`, at desktop width.

1. Click Edit on the SAMPLE CINEMA row, enter a label, select Hide this row from totals, and click Save Row. Let the save be stored and lose its reply.
2. In the same dialog, empty the label, clear Hide this row from totals, and click Save Row. Reload the page.

**Result**: in step 1 the dialog stays open and says the server can't be reached. After step 2 the row is in the list, with no label. Both fields look as they did when the dialog opened, so the form sends them again only because it can't know what was stored.

## When something crashes

ERR-05 to ERR-08 check what a crash shows, and the others what leaves the app. A crash shows one of three pages: beside the sidebar when a screen crashed, on its own when something around the screens did, and a global page when the whole app did. A crash in a click or a save shows none of them, because the page is already drawn. The build for ERR-01, ERR-02 and ERR-09 to ERR-14 has a made-up Sentry key whose address is a collector on this machine: start it with `npm run sandbox:prod -- --reports`, and add `--reports` to the flows. Nothing in the sandbox ever reaches Sentry.

### ERR-01 A crash in the browser sends a scrubbed report

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, last month, US view, with made-up private text in the address, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths.

1. Make the browser's history fail with an error that quotes the private text, then click Germany.

**Result**: the collector gets one report. It names the class of error, the route `/budget`, and the app's own script, line and column. It holds no message, address, private text, browser name or breadcrumb, and it tells Sentry not to work out an IP address. The page asks nothing of any other address.

### ERR-02 A crash on the server sends a scrubbed report

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing. The save never runs.
- **Start**: as ERR-01.
- **Automated in**: `errorReports.spec.ts`, at desktop width.

1. Change an amount and click Save Budget, with the save's contents broken on the way, so the server's error quotes them.

**Result**: the collector gets one report from the server, for the route `/budget`, with the same limits as ERR-01.

### ERR-03 Without a key, a crash, a broken import or a failed save sends nothing

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: as ERR-01, on a server without `--reports`, which is the default.
- **Automated in**: `errorReports.spec.ts`, at desktop width.

1. Do step 1 of ERR-01, step 1 of ERR-02 and step 1 of ERR-05, then step 2 of ERR-10 and step 2 of ERR-11.

**Result**: the import and the save show the same messages as with a key. The page asks nothing of any address but the app's and the local Supabase's.

### ERR-04 Source maps aren't served

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/budget`, in production mode.
- **Automated in**: `errorReports.spec.ts`.

1. Open the address of each script on the page, then the same address with `.map` at the end.

**Result**: each script opens, and each `.map` address gives 404.

### ERR-05 The test error

- **Session**: Fake owner, then None, then the second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/test-error`. No screen links to it.
- **Automated in**: `errorPages.spec.ts`, at both widths.

1. Logged in, go to `/test-error`.
2. Click Try Again.
3. Logged out, go to the same address.
4. Log in with the second user's email and password, stop at Enter Code, then go to the same address.

**Result**: step 1 shows "Something Went Wrong" and "This page hit an error and can't be shown. Try again, or open another page.", beside the sidebar, and nothing about the error itself. The browser's tab reads "Something Went Wrong · Budget Builder". Step 2 asks the server again, and the page stays, because this address crashes every time. Step 3 opens Log In, and step 4 opens Enter Code.

### ERR-06 A screen that crashes

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`.
- **Automated in**: `errorPages.spec.ts`, at both widths, which takes away the app's right to read the settings in the sandbox's database.

1. Make reading the settings fail, then click Budget in the sidebar. On a phone, open the menu at the top left first.
2. Let it work again, then click Try Again.
3. Do step 1 again from `/import`. Let it work again, then click Rules in the sidebar.

**Result**: step 1 shows the page from ERR-05, with Budget selected in the sidebar, and the browser's tab reads "Something Went Wrong · Budget Builder". Step 2 opens Budget, and step 3 opens Rules. The tab names each of them, not the error.

If a run is stopped halfway, every screen can stay broken in the sandbox. `npm run sandbox:flows -- errorPages.spec.ts` puts it right, because each test there gives every right back at its end.

### ERR-07 A crash around the screens

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: any page.
- **Automated in**: `errorPages.spec.ts`, at both widths, in the same way as ERR-06.

1. Make reading the settings fail, then go to `/budget` by its address.
2. Let it work again, then click Try Again.

**Result**: step 1 shows "Something Went Wrong" and "Budget Builder hit an error and can't open. Try again, or come back in a few minutes." in a card like Log In's, with no sidebar. Step 2 opens Budget.

### ERR-08 A crash of the whole app

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `errorPages.spec.ts`, at both widths. Step 1 makes the part of Next that names each new page to a screen reader fail, because nothing outside the app can make its root layout fail.

1. Make the app fail outside every page, then go to `/`.
2. Let it work again, then click Try Again.

**Result**: step 1 shows the words from ERR-07, in the system's own font, with nothing else on the page. Step 2 opens the Overview.

### ERR-09 A crash that shows an error page is reported once

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: any page, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths.

1. Go to `/test-error`.
2. Make reading the settings fail, as in ERR-07, and go to `/budget`.
3. Make Transactions fail while the browser draws it, with an error that quotes made-up private text, and go to `/transactions`.
4. Make the whole app fail, as in ERR-08, with the same error, and go to `/`.
5. Go to `/no-such-page`.

**Result**: steps 1 to 4 each send exactly one report, with the same limits as ERR-01. Step 1's comes from the server and says `TestError`, `test-error` and the route `/test-error`. Step 2's comes from the server and says that `read-settings` failed, though both the page and what's around it needed it. Those of steps 3 and 4 come from the browser, and hold none of the private text. Step 5 sends nothing.

### ERR-10 A broken import is reported, and a wrong file isn't

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/import`, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths.

1. Import a CSV that isn't a bank statement.
2. Take away the app's right to store an import in the sandbox's database, then import good statements.

**Result**: step 1 shows the message from IMP-04, and nothing is sent. Step 2 shows "The import didn't finish. Try again. Rows already stored are skipped.", and the collector gets one report from the server, for the route `/import`. It says the class of error and that `import-transactions` failed. It holds no file name, no row and nothing the database said.

If a run is stopped halfway, imports, adding a category, the Rules screen or every screen can stay broken in the sandbox. `npm run sandbox:flows -- errorReports.spec.ts` puts it right, because each test there gives every right back at its end.

### ERR-11 A save the database refuses is reported, and a taken name isn't

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/settings`, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths.

1. Add a category with the name of one that exists.
2. Take away the app's right to add a category in the sandbox's database, then add one with a new name.

**Result**: step 1 says the name is taken, as in SET-01, and nothing is sent. Step 2 says "The category wasn't saved. Try again.", and the collector gets one report from the server, for the route `/settings`. It says the class of error and that `add-category` failed. It holds neither name and nothing the database said.

### ERR-12 A screen that can't be read is reported

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: any page, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths.

1. Take away the app's right to read the rules in the sandbox's database, then open `/rules` by its address.

**Result**: the screen says "The rules can't be loaded. Reload the page to try again.", and the collector gets one report from the server, for the route `/rules`. It says that `read-rules` failed, and holds nothing the database said.

### ERR-13 A backup that comes back short is reported

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing. No file is downloaded.
- **Start**: `/settings`, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths, which drops one row from the database's reply.

1. Click Back Up, with a row missing from the reply for transactions.

**Result**: the message is step 2's from SET-07. The collector gets one report from the browser, for the route `/settings`. It says the class of error and `table-incomplete`. It holds no merchant, no amount and no table's name.

### ERR-14 A login service that can't be reached is reported, and a wrong password or code isn't

- **Session**: None. Log in as the second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/login`, on a server with `--reports`.
- **Automated in**: `errorReports.spec.ts`, at both widths, which cuts the log-in request off in step 2.

1. Log in with a wrong password.
2. Log in with the right one while the login service can't be reached.
3. Log in with the service back, and enter a wrong code.

**Result**: steps 1 and 3 show the messages from AUTH-02 and AUTH-03, and nothing is sent. Step 2 says "The login service can't be reached. Check your connection and try again.", and the collector gets one report from the browser, for the route `/login`. It says the class of error and `log-in`. It holds no email address, no password and no code.

## Security headers

Every flow in this folder also fails if the security policy blocks something the app needs. They all take `test` from `test.ts`, which listens for it. The policy is only sent in production mode, because React needs `eval` in development.

### SEC-01 The browser is told what it may load

- **Session**: Fake owner, then no one.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`, in production mode.
- **Automated in**: `securityHeaders.spec.ts`, at desktop width. The headers don't depend on the width.

1. Ask for every screen, an address that isn't one, a script file and `/favicon.ico`, and read the headers of each answer.
2. Load the Overview twice.
3. On the Overview, add a script to the page by hand, then ask for an address that isn't the app's or Supabase's.
4. Logged out, ask for `/login`.

**Result**: every answer in steps 1 and 4, redirects to Log In or from it included, has `strict-transport-security`, `x-content-type-options`, `referrer-policy` and `content-security-policy` once each, and the policy says no other site may show the app in a frame. An address with a slash too many, such as `/budget/`, gets a redirect without them: Next answers it by itself, and there's no page in it. Each page load has a new nonce, and every script on the page carries it. In step 3 the script doesn't run and nothing is sent.

## Accessibility

Each screen is scanned with axe against WCAG 2.2 AA, for what a tool can find: contrast, names, roles and the size of targets. The keyboard and VoiceOver are checked by hand, in each screen's own ticket (#108 to #115). Faults from before the scan are listed by screen and rule in `knownFindings.ts`, and that list only gets shorter. Dialogs and a screen's other states aren't scanned yet.

### A11Y-01 No screen has a new accessibility fault

- **Session**: Fake owner. None for Log In. The second user, then the setup user, stopped before the code. New owner for the setup step.
- **Release**: Go-live.
- **Changes**: Nothing that stays. The trip it opens is added first and taken out after. CTY-01, which reaches the setup step, chooses the new owner's countries.
- **Start**: each screen in `screenList.ts`, by its address.
- **Automated in**: `accessibility.spec.ts`, at both widths. The setup step's two screens are in `countriesSetup.spec.ts`, Login Unavailable in `authOutage.spec.ts`, the two pages for a crash outside the screens in `errorPages.spec.ts`, the demo's pages in `demo.spec.ts`, and Recurring with charges in `recurring.spec.ts`. Overview, Budget, Accounts and Transactions are scanned on months that are over, so a scan finds the same on any day of the month.

1. Open the screen, and wait until it has loaded.
2. Scan it.
3. Compare the serious and critical faults with the screen's known list. Do the same with the text whose contrast axe can't tell, such as text on a gradient.
4. On Log In, take the name off the Log In button and scan again.

**Result**: the two are the same. A fault that isn't listed fails the flow, and the message names the rule, the element and what's wrong with it. A listed fault that's gone fails it too, and the message says to take it off the list. Text that axe can't judge for a new reason fails as well, and every such text is in the run's output. In step 4 the scan names the rule and the screen, so it can be seen to work.

### A11Y-02 Every text, icon and focus color stands out on the glass

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.
- **Automated in**: `accessibility.spec.ts`, at desktop width. The colors don't depend on the width.

1. Read every color the app has for text, icons and the focus ring. Lines between rows aren't measured, because nothing depends on seeing them.
2. Draw a card and a dialog, each with a badge, on the app's background. Work out from their styles the darkest color, with no glow, and the lightest, with the glow at full strength. Take a picture, and check that it lies between the two.
3. Work out how far each color stands out from both.

**Result**: text is at least 4.5 to 1, and an icon or a focus ring at least 3 to 1. A color that isn't is on the known list, and the message says its ratio.

### A11Y-03 The edge of each kind of control stands out

- **Session**: Fake owner, then None.
- **Release**: Go-live.
- **Changes**: Nothing. The amount it types is refused.
- **Start**: `/budget` on last month.
- **Automated in**: `accessibility.spec.ts`, at desktop width.

1. On Budget, look at the amount for Dining. Type "abc", click Save Budget, and look at it again.
2. On Transactions, look at the Type filter. On the Overview, look at Show Table, and at Log Out in the sidebar.
3. Logged out, look at Email on Log In.
4. Work out how far each one's edge, as it's drawn, stands out from what's around it.

**Result**: each edge is at least 3 to 1. A control whose edge isn't is on the known list, by kind, and the message says its ratio.

## Reimbursements

The owner marks one in Edit Row, and chooses its payments there or under Reimbursements in the Review Inbox. RMB-01 to RMB-05 put theirs straight into the sandbox's database, because they check what the screens show, not how it's made.

### RMB-01 Two saves at the same moment

- **Session**: Second user, with rows made for this check and taken out after it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: The sandbox's database. There's no screen.
- **Automated in**: `reimbursementLocks.spec.ts`.

1. Link $100.00 back to a $100.00 payment, and hold that save open for 2 seconds.
2. Meanwhile, link another $100.00 to the same payment.
3. Make two saves at once that name the same two payments in opposite orders, 10 times.

**Result**: the second save in step 2 waits for the first, then is refused, because nothing is left of the payment. In step 3 every save goes in, and none waits forever.

### RMB-02 Every screen with a reimbursement stored

- **Session**: Owner.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: The sandbox's database, through its API.
- **Automated in**: `reimbursementRow.spec.ts`, at desktop width.

1. Make a row of income a reimbursement, and link $1.00 of it to a payment.
2. Open every screen in the sidebar.
3. Open Transactions for each row's month.

**Result**: every screen opens with its heading and none says that something can't be loaded, and both rows are listed.

### RMB-03 Money paid back counts in every figure

- **Session**: Fake owner, with two rows made for this check and taken out after it: a $200.00 Dining payment on Checking 30 months ago, and $100.00 in on Savings the month after.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/`, with the US view. The reimbursement is made in the sandbox's database.
- **Automated in**: `reimbursementFigures.spec.ts`, at both widths.

1. Make the $100.00 a reimbursement with no payment, and open Overview for each of the two months.
2. Choose the $200.00 payment for it, and open both months again.
3. Open Budget for the payment's month, and open Dining.
4. Open Accounts for Checking, with From and To at the payment's month.

**Result**: in step 1 the later month's Income is $100.00 and the payment's month has $200.00 spent. In step 2 that Income is $0.00, and the payment's month has $100.00 spent and a Net Saved of -$100.00. In step 3 Dining has $100.00 spent, and the row still shows -$200.00. In step 4 the donut's middle figure is $100.00.

### RMB-04 Each side of a reimbursement names the other

- **Session**: Fake owner.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/transactions`, 14 months ago, where the seed has three dinners. A friend paid part of one back that month, and part of another the month after.
- **Automated in**: `reimbursementScreens.spec.ts`, at both widths.

1. Read the dinners and the friend's row.
2. Search for HARBOR and select Show Hidden. Click Edit on SAMPLE HARBOR GRILL, then the link to the other month under Paid Back.
3. Read that month's four rows.
4. Click Edit on SAMPLE FRIEND B, then the link to the other month under Pays Back.
5. Open Budget 14 months ago, and open Dining.
6. Open Overview 13 months ago.

**Result**: in step 1 a dinner that was paid back still shows the bank's -$200.00, with $100.00 counted under it and a Paid back tag. The friend's row has a Pays back tag. In step 2 Paid Back names SAMPLE FRIEND B, its date, its account and the $100.00 used, and what counts. The link closes Edit Row, clears the search and the filters, and opens the month after with SAMPLE FRIEND B in view. Show Hidden stays selected. In step 3 one row says $20.00 is left over and counted as income, and one waits for a payment and has no tag. The pizza that was paid back in full has $0.00 counted. In step 4 Pays Back names SAMPLE HARBOR GRILL and the part it uses, and the link leads back with no dialog open. In step 5 Dining has $218.50 spent, and two rows say what was paid back and when. In step 6 Income says it includes $65.00 left over from reimbursements.

### RMB-05 A reimbursement across to a hidden German account

- **Session**: Fake owner, with five rows and an exchange rate made for this check and taken out after it: a €200.00 German hotel with $100.00 back from one person and €50.00 from another, and a US dinner with euros back.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done. Countries is set to US Only and back in the sandbox's database.
- **Start**: `/transactions`, 28 months ago.
- **Automated in**: `reimbursementScreens.spec.ts`, at both widths.

1. Read the hotel with US and Germany, and click Edit on it.
2. Click Cancel, then click Edit on the €50.00.
3. Open Budget for the month in Combined, and open Dining.
4. Change to US Only, and read the month on Transactions again.
5. Click Edit on the dinner.

**Result**: in step 1 the hotel shows -$216.00, -€200.00 and $62.00 counted. Paid Back names both people, with $100.00 and €92.59, then $54.00 and €50.00. In step 2 Pays Back shows the hotel's dollars and euros, and the part as $55.00 and €50.00, because that row has a rate of its own. In step 3 the hotel says $54.00 and $100.00 were paid back, and $62.00 counts. In step 4 the dollars back say they pay back a payment that isn't shown, the dinner still has $100.00 counted, and nothing on the page is German. In production mode, the page's data doesn't hold the German rows' text or IDs either. In step 5 Paid Back has only the date and the part, with no account and no link.

### RMB-06 Half of a dinner back, from Review to Budget

- **Session**: Fake owner, with four rows made for this check and taken out after it: a $200.00 dinner and a $30.00 one 34 months ago, and $100.00 and $150.00 in the month after.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review`.
- **Automated in**: `chooseReimbursement.spec.ts`, at both widths.

1. Open the friend's group, and click Change on its row.
2. Select Reimbursement as the type, and click Save Row.
3. Open Reimbursements, and click Choose Payment... on the friend's row.
4. Select the $200.00 dinner, and click Save Payments.
5. Open Budget for the dinner's month, and open Dining.

**Result**: in step 2 Pays Back says no payment is chosen yet, and the row leaves Merchants once it's saved. In step 3 the tab lists the row and what the waiting rows count as meanwhile. Choose Payment suggests both dinners and selects neither. In step 4 the part is 100.00, and $100.00 of $200.00 counts. The row leaves the tab. In step 5 Dining has $130.00 spent, and the dinner says $100.00 was paid back.

### RMB-07 Mark a reimbursement in Edit Row, change it and change it back

- **Session**: Fake owner, with RMB-06's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 33 months ago.
- **Automated in**: `chooseReimbursement.spec.ts`, at both widths.

1. Click Edit on the friend's row, select Reimbursement, choose the $200.00 dinner and click Done. Click Change Payment..., then Cancel. Click Cancel in Edit Row.
2. Do the same again, and click Save Row.
3. Click Edit, select Income and click Save Row.
4. Click Edit, select Reimbursement and click Save Row.

**Result**: in step 1 Pays Back lists the dinner and says it isn't saved yet. Change Payment... opens with the dinner selected. Cancel in Edit Row leaves the row as it was. In step 2 one save stores the type and the payment, and the row has a Pays back tag. In step 3 a warning says the reimbursement stops counting against the payment, and the tag goes. In step 4 the dinner is listed again before saving, and the tag and the link come back.

### RMB-08 Parts that don't fit

- **Session**: Fake owner, with RMB-06's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review?section=reimbursements`.
- **Automated in**: `chooseReimbursement.spec.ts`, at desktop width.

1. Click Choose Payment... on the friend's row, select the $200.00 dinner, and enter 150 as its part.
2. Click Reset Parts.
3. In the sandbox's database, link $150.00 from someone else to the dinner. Click Save Payments.
4. Click Save Payments again.

**Result**: step 1 says the parts are $50.00 more than the reimbursement, and Save Payments is unavailable. An amount that isn't finished, such as 15., is only called wrong once its field loses focus. Step 2 puts 100.00 back. Step 3 says the reimbursement wasn't linked and why, and the dinner now has $50.00 left to pay back and a part of 50.00. Step 4 stores that.

### RMB-09 A failed or lost save in Choose Payment

- **Session**: Fake owner, with RMB-06's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review?section=reimbursements`.
- **Automated in**: `chooseReimbursement.spec.ts`, at desktop width.

1. Choose the $200.00 dinner with a part of 60, and double-click Save Payments with the connection held. Try the fields and Escape.
2. Let the save fail.
3. Click Save Payments, and lose its reply.
4. Click Save Payments again.

**Result**: in step 1 nothing in the dialog can be used, and Escape doesn't close it. After steps 2 and 3 it says the server can't be reached and keeps the 60. Step 2 stored nothing. After step 4 the dialog closes, and the link is stored once.

### RMB-10 Choose Payment while its payments are late

- **Session**: Fake owner, with RMB-06's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review?section=reimbursements`, with the $100.00 and the $150.00 both waiting.
- **Automated in**: `chooseReimbursement.spec.ts`, at desktop width.

1. Click Choose Payment... on the $100.00 with the connection held, then click Cancel.
2. Click Choose Payment... on the $150.00, and let only the first reply through.
3. Let the second reply through.
4. After a reload, click Choose Payment... on the $100.00, and hold the reply for more than 30 seconds.

**Result**: in step 2 the dialog still says it's loading, and nothing in it is about the $100.00. In step 3 it names the $150.00. In step 4 it says the payments can't be loaded because the server hasn't answered, with a Reload button, and says nothing about a change being saved. Save Payments is unavailable.

### RMB-11 A save that couldn't hide the last row of the inbox

- **Session**: Fake owner, with RMB-06's rows. The friend's row is the only one the inbox has: the flow hides the others, and shows them again after it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review`.
- **Automated in**: `chooseReimbursement.spec.ts`, at desktop width.

1. Click Change on the friend's row. Its group is open, because it's the only one. Set the type to Reimbursement, choose the $200.00 dinner, and select Hide this row from totals.
2. In the sandbox's database, refuse to hide that row. Click Save Row.
3. Allow it again. Click Save Row.

**Result**: after step 2 the dialog stays open and says that the reimbursement was saved, but the row wasn't hidden, so it's showing now. The payment is stored. Behind the dialog the inbox says that all rows are reviewed. In step 3 the row is hidden and the dialog closes, and the page shows "All rows are reviewed", with no tabs.

## Splits

SPL-09 to SPL-14 use the Split form. The others put their splits straight into the sandbox's database, to check one thing at a time.

### SPL-01 A split through the API

- **Session**: Owner.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: The sandbox's database, through its API.
- **Automated in**: `splitRow.spec.ts`, at desktop width.

1. Split a payment into two parts that are one cent off.
2. Split it into two parts that add up, and read the row back with its parts.
3. Change the row's type by itself.
4. Open every screen in the sidebar, then Transactions for the row's month.
5. Take the split away.

**Result**: steps 1 and 3 are refused, and nothing changes. In step 2 the row is Split, has no category, and has both parts in order. In step 4 every screen opens and none says that something can't be loaded, and the row is listed.

### SPL-02 A split and a reimbursement at the same moment

- **Session**: Second user, with rows made for this check and taken out after it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: The sandbox's database. There's no screen.
- **Automated in**: `reimbursementLocks.spec.ts`.

1. Link $100.00 back to a payment, and hold that save open for 2 seconds.
2. Meanwhile, split the same payment.

**Result**: the split waits for the link, then is refused, because the payment was paid back.

### SPL-03 Open a split row, and find it by its parts

- **Session**: Fake owner, with three rows made for this check and SPL-04 to SPL-08, and taken out after each: a $37.96 app store charge split into four parts, one of them Personal and with no name, a $6.50 coffee, and a €30.00 German charge split into three.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 38 months ago.
- **Automated in**: `splitScreens.spec.ts`, at both widths.

1. Read the app store's row.
2. Click Show 4 Parts, then Hide 4 Parts.
3. Select Spending in Type, then Entertainment, which one part has.
4. Select All Types, and search for part of another part's name.

**Result**: in step 1 it's one row with the bank's -$37.96, a Split badge and 4 Parts, and the subtitle counts 3 rows. In step 2 the parts show in order, each with its name, category and amount. The Personal one says "No Label" and "Personal, not in the budget". The subtitle still counts 3 rows. In steps 3 and 4 only this row is left, and it's open. The parts that don't fit are dimmed, and a screen reader says which one matches the filters.

### SPL-04 A split charge in every figure

- **Session**: Fake owner, with SPL-03's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/budget`, US view, 38 months ago.
- **Automated in**: `splitScreens.spec.ts`, at both widths.

1. Open Entertainment.
2. Open Overview for the month.
3. Open Accounts for Checking, with From and To at the month.

**Result**: in step 1 Entertainment has $16.99 spent, and lists the part's name and amount with the bank text under it. In step 2 Spent is $39.47: the coffee, and the charge without its Personal part. In step 3 the donut's middle figure is $39.47, Personal is $4.99, and Top Merchants lists the app store with $32.97 and one visit.

### SPL-05 A split German charge, and US Only

- **Session**: Fake owner, with SPL-03's rows and an exchange rate made for this check and taken out after it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done. Countries is set to US Only and back in the sandbox's database.
- **Start**: `/transactions`, 38 months ago.
- **Automated in**: `splitScreens.spec.ts`, at both widths.

1. Click Show 3 Parts on the German row.
2. Open Overview for the month in Germany, then in Combined.
3. Change to US Only, and open Transactions and Overview again.

**Result**: in step 1 the row shows -$32.51 and -€30.00. Its parts are -€10.00 each, and -$10.84, -$10.83 and -$10.84, which add up to the row's dollars. In step 2 Spent is €20.00 in Germany and $61.14 in Combined. In step 3 the subtitle counts 2 rows, nothing on the page is German, and Spent is $39.47. In production mode, the page's data doesn't hold the German row's text, parts or ID either.

### SPL-06 Edit a split row

- **Session**: Fake owner, with SPL-03's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 38 months ago.
- **Automated in**: `splitScreens.spec.ts`, at both widths.

1. Click Edit on the app store's row, enter a label and click Save Row.
2. Click Edit again, select Hide this row from totals and click Save Row.
3. Open Overview for the month, then Transactions with Show Hidden.
4. At desktop width, with the row not split yet, open Edit Row, enter a label and select Income. Split the row in the sandbox's database, as another tab would. Click Save Row twice.

**Result**: in step 1 Edit Row says the row is split into 4 parts, and has no Type or Category. The label shows with the bank text under it, and all four parts are still there. In step 2 the row leaves the list. In step 3 Spent is $6.50, and the hidden row still has its parts. In step 4 the first click is refused because the row is split, and Edit Row then has no Type or Category. The second click saves the label alone, and the row stays split.

### SPL-07 Delete a category that a part uses

- **Session**: Fake owner, with SPL-03's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done. It adds a category and deletes it.
- **Start**: `/settings`.
- **Automated in**: `splitScreens.spec.ts`, at desktop width.

1. Add a category. In the sandbox's database, give it to a part of the app store's row. Click its delete button.
2. Take the row out of the sandbox's database, and click the delete button again.

**Result**: step 1 says the category can't be deleted because it has 0 transactions, 1 split part and 0 rules, and to change those first. Step 2 deletes it.

### SPL-08 A split row in the Review Inbox

- **Session**: Fake owner, with SPL-03's rows. The app store's row is marked as a possible duplicate in the sandbox's database.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review`.
- **Automated in**: `splitScreens.spec.ts`, at desktop width.

1. Look for the row under Merchants, No Merchant and Possible Transfers.
2. Open Possible Duplicates, and click Dismiss on it.
3. Open Transactions for its month.
4. Open No Merchant with a row whose text is only a removed number, and select a category for it. Split the row in the sandbox's database, as another tab would. Click Save Row.

**Result**: in step 1 it's in none of them, because a split row is decided. In step 2 it's listed with the bank's amount, and leaves. In step 3 it's still split into its 4 parts. In step 4 the row's card leaves, and a notice above the list names the row and says it wasn't saved, because it's split into parts.

### SPL-09 Split a bill with two remembered parts

- **Session**: Fake owner, with three bills of one media store made for this check and SPL-10 to SPL-14, and taken out after each. The first two are split and a month apart. Both have Cloud Storage 200 GB for $2.99 and Musicbox Family for $16.99, and the second has Paper Notes for $1.99 too. The third is $37.96, a month later, and needs review.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 41 months ago.
- **Automated in**: `splitForm.spec.ts`, at both widths.

1. Click Split... on the third bill.
2. Click Add Part. Type Language Lessons and 12.99, and select Health.
3. Click Add What's Left. Type Star Map, and select Personal, not in the budget.
4. Click Save Split, then Show 4 Parts.

**Result**: in step 1 focus is on Add Part, and the form has the two parts that were on both bills, with their amounts, categories and "Suggested: on the ... and ... bills". Paper Notes is offered as "Seen once". $17.98 is left, and Save Split is unavailable. In steps 2 and 3 the new part's label has focus at once, and $4.99, then nothing is left. In step 4 a notice says the row was split into 4 parts, and they show under the row in order. It took 8 clicks, with a menu counted as 2.

### SPL-10 Settle what's left or over

- **Session**: Fake owner, with SPL-09's rows. The third bill is $20.98, a dollar more than its two remembered parts.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 41 months ago.
- **Automated in**: `splitForm.spec.ts`, at desktop width.

1. Click Split... on the third bill, then Add $1.00 Here under Musicbox Family.
2. Change that amount back to 16.99, stopping at 16. on the way. Take its category away, and click Spread What's Left. Select the category again.
3. Change it from 17.84 to 17.85, and click Take $0.01 Off the Largest Part.
4. Click Add beside Paper Notes. Remove that part again, and click Save Split.

**Result**: step 1 makes it $17.99, nothing is left, and Save Split has focus. In step 2, 16. is only called wrong once the field loses focus. The dollar is shared by size, $3.14 and $17.84, and focus goes to the missing category. In step 3 the form first says it's $0.01 over, and then nothing is left. In step 4 it's over by $1.99, and the form says that Paper Notes is $1.99 and to remove it if it's no longer on the bill. The two parts are saved.

### SPL-11 Change a split, and remove it

- **Session**: Fake owner, with SPL-09's rows. The second part of the second bill is in a trip, which goes straight into the sandbox's database.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 42 months ago.
- **Automated in**: `splitForm.spec.ts`, at both widths.

1. Click Edit on the second bill, then Edit Split...
2. Rename its second part and lower its amount to 14.99. Click Add What's Left and type Musicbox Family. Click Save Split.
3. Click Edit Split... on the row, then Remove Split... and Remove Split.

**Result**: in step 1 the form opens with the stored parts and suggests none, with focus on Cancel. The second part shows its trip, and the others show No Trip. In step 2 the typed name brings its category from the other bill. Both dialogs close, and a notice says the split was saved. The renamed part is still in its trip, and no other part is in one. In step 3 a question says that the 4 parts go, with their labels and categories, and that the row goes back to the Review Inbox. It also says that the row won't be in a trip, because the parts aren't all in the same one. The row is then Spending with no category.

### SPL-12 Split a row in the Review Inbox

- **Session**: Fake owner, with SPL-09's rows, and a $20.00 charge from a shop that was never split.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review`.
- **Automated in**: `splitForm.spec.ts`, at both widths.

1. Open the media store's group, and click Split... on its row. Click Add What's Left, select a category and click Save Split.
2. Open the other shop's group. Click Change on its row, then Split... Enter 15, select Dining, click Add What's Left, and select Personal, not in the budget. Click Save Split.

**Result**: in step 1 the row leaves the inbox, and a notice says it was split into 3 parts. In step 2 the row itself has no Split... button, and Edit Row does. The parts are saved with no labels, both dialogs close, and the row leaves the inbox.

### SPL-13 A split when something goes wrong

- **Session**: Fake owner, with SPL-09's rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 41 months ago.
- **Automated in**: `splitForm.spec.ts`, at desktop width.

1. Hold the read of the earlier bills. Click Split... on the third bill, type Musicbox Family, and let the read through. Click Cancel. Refuse the read of the trips in the sandbox's database, click Split... again, then Cancel, and allow it again.
2. Lose the read of the earlier bills. Click Split... again, fill in two parts by hand, and click Save Split.
3. With the row not split again, fill in the form, lose the reply to Save Split, and click it again.
4. With the row not split again, fill in the form. Split the row in the sandbox's database, as another tab would, and click Save Split twice.

**Result**: in step 1 the form can be used while it says it's looking at earlier bills, and that every part gets the row's trip. What was typed stays and gets its category, and the other purchases are only offered. With only the trips missing, the parts are filled in from earlier bills, and the form says that trips can't be loaded and that every part gets the row's trip. In step 2 the form says that earlier bills and trips can't be loaded, that the row can still be split by hand, and that every part gets the row's trip. The split is saved. In step 3 the form stays open and says the server can't be reached. The second click closes it, and the parts are the ones stored the first time. In step 4 the save is refused both times, because the split has changed since the form opened. The other tab's parts are untouched, and opening the form again shows them.

### SPL-14 A payment that was paid back

- **Session**: Fake owner, with SPL-09's rows. The third bill is Spending, and $10.00 back is linked to it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/transactions`, 41 months ago.
- **Automated in**: `splitForm.spec.ts`, at desktop width.

1. Look at the row, then click Edit on it.

**Result**: neither the row nor Edit Row offers a split. Edit Row says a reimbursement is linked to this payment, so it can't be split, and what to do first.

## Trips

TRP-01 makes its trip on the screens. The others put theirs straight into the sandbox's database, to check one thing at a time, and the rows that are in them too. TRP-09 chooses the trips of a split row's parts on the screen, TRP-10 a whole row's, and TRP-11 several rows' at once.

### TRP-01 A trip across months and countries

- **Session**: Fake owner, with five rows made for this check and TRP-02 to TRP-10, and taken out after each: a $600.00 flight in one month, then a €500.00 hotel at 1.08, a $200.00 dinner and a €40.00 train at 1.10 in the next, and $100.00 a friend paid back for the dinner a month later.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Go to the address of a trip that doesn't exist.
2. Open the list. Click New Trip, type Sample Coast Trip and click Create Trip.
3. Add three trip categories with a planned amount: Flights 700, Lodging 600 and Food 200.
4. With the four payments in the trip, open it again from the list.
5. Click Trips in the sidebar.

**Result**: step 1 shows "Page Not Found". The list first says "No Trips Yet". Step 2 opens the new trip, which has no transactions. After step 3 nothing is spent and $1,500.00 is left. In step 4 the trip shows $1,284.00 spent and $216.00 left. The train has no trip category, so its $44.00 is under No Trip Category, and a note says that the plan's Left includes it. The rows are under their two months, $684.00 and $600.00, with euros under the German ones. The dinner shows -$200.00, "Paid back $100.00 on ..." with the account, and counts $100.00. Step 5 lists the trip with the same total and what's left, its months, its newest row and 4 rows. Nothing scrolls sideways.

### TRP-02 Rename, reorder and delete

- **Session**: Fake owner, with TRP-01's trip and a second trip with nothing in it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Open the trip and click Rename Trip. Type the second trip's name in lower case, and click Save. Type a new name, one word of 40 letters, and click Save.
2. Under Trip Categories, move Food up. Rename it to Meals.
3. Delete Meals.
4. Add a trip category called Extras, and delete it. Add it again with a planned amount of 50, and delete it.

**Result**: in step 1 the taken name is refused in words, and the new one is the page's heading. It wraps, there and in step 3's question, so nothing scrolls sideways. In step 2 Food is second at once and stays there, and the dinner's row says Meals. Step 3 asks first: 1 transaction stays in the trip under No Trip Category, and the planned amount of $200.00 is deleted. After it, the dinner has no trip category, and the trip's total is the same with $200.00 less planned. In step 4 the empty Extras goes at once, and the one with a planned amount asks first.

### TRP-03 Delete a trip

- **Session**: Fake owner, with a trip that holds the flight.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at desktop width.

1. Open the trip. Put the dinner in it in the sandbox's database, as another tab would. Click Delete Trip, then Delete Trip in the question.
2. Click it again, and lose the reply.
3. Click it once more.

**Result**: the question first says that 1 transaction leaves the trip and stays in the budget. In step 1 nothing is deleted, because the number has changed, and the question now says 2. In step 2 the trip is deleted, and the question says the server can't be reached. Step 3 opens Trips, which says "No Trips Yet". Both rows are still Spending, in no trip.

### TRP-04 A trip with US Only

- **Session**: Fake owner, with TRP-01's trip, and Countries on US Only. It's switched back after the check.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Look at the list, then open the trip.

**Result**: the list says that rows on hidden accounts aren't in its totals. The trip shows $700.00 spent and $800.00 left, from 2 rows, and says that 2 rows on hidden accounts aren't in the total or in Left. Nothing names a German row or account, and in production mode nothing of one is in the page's data.

### TRP-05 Rows that don't count, and edits elsewhere

- **Session**: Fake owner, with TRP-01's trip. The train is Personal, and the flight is split into $450.00 of seats and a $150.00 Personal snack box.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Open the trip.
2. Click Edit on the train, select Spending and a category, and click Save Row.
3. Click Edit on the dinner, then Show in ... under Paid Back. Click Edit on the friend's row, select Hide this row from totals, and click Save Row.
4. Click Trips in the sidebar, and open the trip.

**Result**: in step 1 the total is $1,090.00. The page says that 1 row and 1 part aren't in it, and lists both as Personal. Each part shows under its own name, with the bank text under it. Step 2 makes the total $1,134.00 at once. After step 3 the list and the trip both show $1,234.00, without a reload.

### TRP-06 Money back for a whole trip

- **Session**: Fake owner, with a trip that holds the flight and the dinner. The friend's $100.00 waits for a payment.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/review`, the Reimbursements tab.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Click Choose Payment... on the friend's row, then Select a Trip's Payments...
2. Click Select Payments. Type SAMPLE in the search field.
3. Click Save Payments, and open the trip.

**Result**: step 1 opens a small dialog with the trip selected, and says what it does. Step 2 selects the flight and the dinner, and shares the $100.00 by what's left of each: $75.00 and $25.00. The line above the list says that 2 payments in the trip are selected, until the search. Nothing is saved before step 3. The trip then shows $700.00.

### TRP-07 Planned amounts that can't be saved

- **Session**: Fake owner, with TRP-01's trip and nothing in it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `trips.spec.ts`, at desktop width.

1. Open the trip. Enter 750 for Flights and 2oo for Food, and click Save Planned Amounts.
2. Clear Food. Click Save Planned Amounts, and lose the reply.
3. Click it again.
4. Add a trip category called Extras with a planned amount of 12,5. Then add one called flights with none.

**Result**: step 1 saves neither amount, and says what's wrong under Food. In step 2 the page says the server can't be reached, and what was typed stays. Step 3 says "Planned amounts saved." Flights has $750.00, and Food has no plan, which isn't a plan of $0.00. Step 4 adds neither, and marks only the field that's wrong: first the amount, then the name.

### TRP-08 A late reply after New Trip

- **Session**: Fake owner, with no trips.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/budget`.
- **Automated in**: `trips.spec.ts`, at desktop width.

1. Click Trips in the sidebar, then New Trip. Type a name and click Create Trip.
2. Go back before the reply comes, and let it come.
3. Open Trips.

**Result**: in step 2 Budget stays open, and the reply doesn't bring the new trip's page. Step 3 lists the trip once.

### TRP-09 Put the parts of a split in trips

- **Session**: Fake owner, with TRP-01's trip and a second trip, Sample City Trip, both with nothing in them.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/budget`, 48 months ago.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Look at the month's total on Budget. On Transactions, click Edit on the $600.00 flight, then Split... Enter Seats and 450, and select a category, the trip and its category Flights. Click Add What's Left, select a category, and click Save Split.
2. Open the trip. Click Edit on Seats, then Edit Split... Select the second trip for Seats, then the first one again. Select the first trip for the other part too, and click Save Split.
3. In the same way, move the other part to the second trip.
4. In the same way, select No Trip for the other part. Look at Budget again.

**Result**: in step 1 the new part shows No Trip, because the row is in none, and it's saved in none. In step 2 the trip category goes when the trip changes, and is No Trip Category when the first trip is selected again. The trips spent $450.00 and $0.00 after step 1, $600.00 and $0.00 after step 2, $450.00 and $150.00 after step 3, and $450.00 and $0.00 after step 4. The trip's own page follows each save at once. Budget shows $600.00 for the month before step 1 and after step 4. Nothing scrolls sideways.

### TRP-10 Put a whole row in a trip

- **Session**: Fake owner, with TRP-01's trip and a second trip, Sample City Trip, which has no trip categories. Both have nothing in them.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/budget`, 48 months ago.
- **Automated in**: `trips.spec.ts`, at both widths.

1. Look at the month's total on Budget. On Transactions, click Edit on the $600.00 flight. Select the trip and its category Flights, and click Save Row.
2. Open the trip. Click Edit on the flight, select the second trip, and click Save Row.
3. Open the second trip and click Edit on the flight. Put it back in the first trip in the sandbox's database, as another tab would. Select No Trip and click Save Row, then Cancel.
4. Open the first trip. Click Edit on the flight, select No Trip, and click Save Row. Look at Budget again.

**Result**: in step 1 Trip Category can't be used until a trip is selected. In step 2 the form opens with the trip and Flights. It then says that saving moves the row out of the first trip, and that the second has no trip categories. The first trip is empty as soon as it's saved. In step 3 nothing is saved, and the form stays open and says that the row's trip has changed. The trips spent $600.00 and $0.00 after step 1, $0.00 and $600.00 after step 2, $600.00 and $0.00 after step 3, and $0.00 each after step 4. Budget shows $600.00 for the month before step 1 and after step 4. Nothing scrolls sideways.

### TRP-11 Put several rows in a trip at once

- **Session**: Fake owner, with four rows made for this check and taken out after it: $58.40, $41.20 and $52.00 of Spending, and $30.00 split into $20.00 of snacks and $10.00 that's Personal. Sample Coast Trip holds the $58.40. Sample City Trip has one trip category, Errands, and no rows.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/budget`, 45 months ago.
- **Automated in**: `tripBulk.spec.ts`, at both widths.

1. Look at the month's total on Budget and at the trips' totals. On Transactions, select the $52.00 row's checkbox, then click Clear. Select it again, click Previous month, then Next month.
2. Select the checkboxes of the three rows that aren't split, and scroll to the end.
3. Type part of one row's name in Search this month, then clear the search.
4. Click Add to Trip... Select the second trip and its category Errands, and click Add to Trip. Look at the trips and at Budget again.
5. On Transactions, select the $41.20 and the $52.00 row, and click Add to Trip... Take the $41.20 row out of its trip in the sandbox's database, as another tab would. Select the first trip and click Add to Trip. Look at the trips and at Budget again.
6. With the keyboard, on Transactions, select the $52.00 row, and press Return on Add to Trip... Split the row in the sandbox's database, as another tab would. Select the second trip, click Add to Trip, then press Return on Cancel.

**Result**: the split row's checkbox can't be used. In step 1 a bar at the foot of the screen says "1 row selected", and it goes both times. In step 2 it says "3 rows selected", and it's below the last row. In step 3 it says "1 row selected" while the search hides the other two, then 3 again. In step 4 the dialog lists the three rows, says that one is in the first trip now and that adding moves it, and counts $151.60. It can't be saved until a trip is selected. After it, Transactions says "3 rows added to Sample City Trip.", the keyboard is on that message, and nothing is selected. In step 5 one row is added, and the notice says that the other wasn't, because its trip has changed. In step 6 the dialog says that the row is split, and adds nothing. After Cancel nothing is selected, and the keyboard goes on from the foot of the list. The trips spent $58.40 and $0.00 before step 1, $0.00 and $151.60 after step 4, and $52.00 and $58.40 after step 5. Budget shows $171.60 for the month each time. Nothing scrolls sideways.

### TRP-12 A new trip whose reply was lost

- **Session**: Fake owner, with a trip called Taken Trip.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `lostReplies.spec.ts`, at desktop width.

1. Click New Trip, type Taken Trip and click Create Trip.
2. Type another name, click Create Trip, and lose the reply after the trip is stored.
3. Type Taken Trip and click Create Trip. Then type the name from step 2 in capitals, and click Create Trip.
4. Open Trips, click New Trip, and type that name once more.

**Result**: step 1 says "A trip with this name already exists." In step 2 the dialog says the server can't be reached. In step 3 Taken Trip is refused again, and the other name opens the trip made in step 2, which is stored once. Step 4 says again that the name exists.

### TRP-13 A new trip with no answer, after a reload

- **Session**: Fake owner, with a trip called Taken Trip.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/trips`.
- **Automated in**: `lostReplies.spec.ts`, at desktop width.

1. Click New Trip, type another name and click Create Trip. Let the trip be stored, and hold its reply back for 30 seconds.
2. Click Reload.
3. Click New Trip, type Taken Trip and click Create Trip.
4. Type the name from step 1 and click Create Trip.

**Result**: in step 1 the dialog says the server hasn't answered, so the change may still be saved, and has Reload. Step 2 lists the trip. Step 3 says "A trip with this name already exists." Step 4 opens the trip made in step 1, which is stored once.

## Recurring

What the page says of a charge depends on the day, so these flows put rows of their own straight into the sandbox's database, dated back from today, and take them out again. Each also has one payment on Sandbox Card from yesterday, so that account's rows reach that far. The seed's own charges are on the page too. Which ones changes with the day of the month, because a monthly charge needs three in a row.

### REC-01 Open Recurring from the sidebar

- **Session**: Fake owner, with a $40.00 phone bill 70, 40 and 10 days ago.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Click Recurring in the sidebar, between Accounts and Transactions. On a phone, open the menu at the top left first.

**Result**: the page opens at `/recurring` with the US view, and lists the phone bill. The sidebar marks Recurring as the current item.

### REC-02 Read what charges cost in a year

- **Session**: Fake owner, with REC-01's phone bill, a power bill of $80.00, $100.00 and $90.00 a month apart, and $600.00 of insurance a year apart.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/recurring`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Read the summary, then the list.

**Result**: the phone bill is Monthly, on Sandbox Card, Ending 2222, at $480.00 a year. The power bill says "Amount varies" and "about $1,080.00". The insurance is Yearly, at $600.00. Together they add $2,160.00 and three charges to the summary, which says that the total is an estimate. Each charge has its last date and amount, its next expected date and its category. The grocer and the coffee shop aren't listed, because they come several times a month. On a phone, each charge is a card with the same facts, and nothing scrolls sideways.

### REC-03 Germany, Combined and US Only

- **Session**: Fake owner, with REC-01's phone bill, and two monthly charges on Sandbox Commerzbank Savings: €20.00 for a mobile contract, last charged 10 days ago, and €15.00 for a club, last charged 40 days ago. Countries is switched to US Only for step 4, and back after it.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/recurring`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Click Germany.
2. Click Combined.
3. Use the browser's Back button.
4. With Countries on US Only, go to `/recurring?view=germany`.

**Result**: step 1 lists the German charges alone, in EUR: €240.00 a year for the mobile contract. The club says "Not imported yet" with the date it was due, because the account's rows don't reach that date. Step 2 lists both countries' charges with yearly costs in USD: $259.20 for the mobile contract, with €240.00 under it. The summary says that euro charges are added at the rate saved with each charge. Step 3 shows Germany again. Step 4 shows the US charges with no view switcher. Nothing names Germany, Commerzbank, Combined or EUR, and in production mode nothing of a German row is in the page's data.

### REC-04 A price that changed

- **Session**: Fake owner, with a streaming service at $11.99, $11.99, then $13.99, and a yearly charge that went from $17.00 to $15.00 55 days ago.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/recurring`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Look at both.

**Result**: the streaming service is under Needs a Look, with "Price went from $11.99 to $13.99, up $2.00", and costs $167.88 a year at the new price. The yearly charge says "Price went from $17.00 to $15.00, down $2.00", and is under Recurring, because a yearly change needs a look for about a month. Each has an arrow that points the way the price went.

### REC-05 A missed charge, one that stopped, and one with no type

- **Session**: Fake owner, with a $42.00 gym last charged 45 days ago, a $64.00 meal kit last charged 100 days ago, $3.00 of storage that has no type yet, and a $25.00 garage that missed one payment and came again 10 days ago, all monthly.
- **Release**: Go-live.
- **Changes**: Nothing, once it's done.
- **Start**: `/recurring`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Read the summary, then the list.

**Result**: the gym is under Needs a Look, with "Expected ..., not charged" and the date. The meal kit is muted under Stopped at the end, with "No charge since ..." and no yearly cost. The storage is under Recurring, says "Needs Review", which opens the Review Inbox, and "Not in the total". The garage is under Recurring at $300.00 a year, as if it had missed nothing. Only the gym's $504.00 and the garage's $300.00 are added to the total. The summary says that a stopped charge, and one with no type yet, aren't counted.

### REC-06 A charge's rows in Transactions

- **Session**: Fake owner, with REC-01's phone bill.
- **Release**: Go-live.
- **Changes**: hides one of the flow's own rows. Nothing, once it's done.
- **Start**: `/recurring`.
- **Automated in**: `recurring.spec.ts`, at both widths.

1. Click the phone bill's name.
2. Click Edit on the row, select Hide this row from totals, and click Save Row.
3. Click Recurring in the sidebar.

**Result**: step 1 opens Transactions for Sandbox Card, in the month of the last charge, filtered to its category. After step 2 two charges are left, which is too few, so step 3 doesn't list the phone bill any more, without a reload.

### REC-07 No recurring charges yet

- **Session**: Second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/recurring`.
- **Automated in**: `secondUser.spec.ts`, at desktop width.

1. Look at the page.

**Result**: it says "No Recurring Charges Yet", and that a monthly charge shows after its third charge and a yearly one after its second. Go to Import opens Import. None of the fake owner's charges show.

## A user with no rows

### EMPTY-01 Every screen, empty

- **Session**: Second user.
- **Release**: Go-live.
- **Changes**: Nothing.
- **Start**: `/`.

1. Open each screen from the sidebar.

**Result**: no screen shows any of the fake owner's rows, categories, rules or amounts.

- Overview says "No Statements Imported Yet".
- Budget says "No categories yet. Add one in Settings to set a budget."
- Trips says "No Trips Yet", with New Trip.
- Accounts says "Add Your First Account", with the Add Account form and no Account picker. Run it before the ACT flows, which add the second user's accounts.
- Recurring says "No Recurring Charges Yet", with Go to Import.
- Transactions says there are no rows in the month, with Go to Import.
- Review Inbox says "Nothing to review yet", with Go to Import.
- Import shows the file picker, as for the owner.
- Rules says "No Rules Yet", and Sorted Automatically says there's nothing to count yet.
- Settings says "No categories yet.", shows US and Germany under Countries, shows USD, says under Savings Balances "No accounts are marked as savings accounts, so there's no balance to show.", and still offers Back Up.

### EMPTY-02 A first budget

- **Session**: Second user.
- **Release**: Go-live.
- **Changes**: adds one category and one budget amount for the second user.
- **Start**: `/settings`.

1. Add a category.
2. Open Budget, US view, current month.
3. Enter an amount for the category and click Save Budget.

**Result**: in step 2, Budget says to set this month's budget, that amounts are in USD, and that a blank category budgets nothing. After step 3, it says "Budget saved." The fake owner's budget doesn't change.

## Before public launch

The demo's Overview (DEMO-05), Budget and Transactions (DEMO-02), Import and Review Inbox (DEMO-03) are built, as a folder of files that the portfolio site serves. The other screens here aren't yet, and the addresses in the table are from before the demo moved there. Each ticket below writes or corrects its flows when it's built. Until then, these describe what its spec asks for.

When #80 lands, the Overview moves to `/overview`, and log in lands there. AUTH-01, AUTH-03, AUTH-05, AUTH-08, NAV-01 and the route table change with it.

| Route | Screen | Flows |
| --- | --- | --- |
| `/` (logged out) | Public intro | PUB-01, PUB-03 |
| `/overview` | Overview | PUB-02 |
| The demo's `/` | Demo Overview | DEMO-05 |
| The demo's `/budget`, `/transactions` | Demo Budget and Transactions | DEMO-02 |
| `/demo`, `/demo/login`, `/demo/login/mfa` | Demo log in and code | DEMO-01, DEMO-04 |
| `/demo/overview` | Demo Overview | DEMO-01, PUB-03 |
| `/demo/rules`, `/demo/settings` | Demo Rules and Settings | DEMO-02, second half |
| The demo's `/review`, `/import` | Demo Review Inbox and Import | DEMO-03 |

### PUB-01 The public intro

- **Session**: None.
- **Release**: Before public launch (#80).
- **Changes**: Nothing.
- **Start**: `/`.

1. Look at the page.
2. Click Owner log in.

**Result**: the intro shows the product's name, a one-line description and three short points. Its footer says it's a personal project with one user and no signup. Step 2 opens Log In. A visitor who has entered a password but no code also sees the intro at `/`.

### PUB-02 The owner's way in

- **Session**: Fake owner.
- **Release**: Before public launch (#80).
- **Changes**: Nothing.
- **Start**: `/`.

1. Go to `/` while logged in.
2. Log out, then log in again with a code.

**Result**: step 1 opens the Overview at `/overview`. Step 2 lands on `/overview`. The sidebar's Overview item opens `/overview`.

### DEMO-05 Open the demo

- **Session**: None.
- **Release**: Before public launch (#82).
- **Changes**: Nothing stored. The demo keeps its data in the page only.
- **Start**: the demo's folder on the portfolio site (#79).
- **Automated in**: `demo.spec.ts` and `demoLinks.spec.ts`, which build the demo first.

1. Look at the Overview.
2. Click Germany, then Combined.
3. Go to the month before.
4. Go to Transactions, then click Back three times.
5. Open the demo with `?embed` in its address, as the portfolio's page does. Click inside it, then reload the frame.

**Result**: the US view opens first, on the month before the visitor's, also on the first and the last day of a month. So the month is over, and no row or balance has a date still to come. A bar says it's sample data, that the household is in the US and Germany, and that reloading the page resets it. Its button opens the code. Step 2 shows euros, then both in dollars with Since Last Month. Step 3 keeps the view. Step 4 goes back to the month, the view and the US view, one at a time. In step 5 the button is Open Full Screen instead, and stays that after a click and after the reload. If a screen crashes, a notice in its place asks for a reload, and the other screens still open. The demo asks no other site for anything, and sets no cookie and no storage. Its folder has a `licenses.txt` for the packages and fonts in it. Every link on a screen when it opens leads to its page after a rest on it, by mouse, keyboard or finger, and asks for nothing until then. A click that comes just as the demo starts works too.

### DEMO-01 Demo log in and code

- **Session**: None.
- **Release**: Before public launch (#82).
- **Changes**: Nothing stored. The demo keeps its data in the page only.
- **Start**: `/demo`.

1. `/demo` opens the demo's Log In, with the details filled in and a line saying they're made up.
2. Click Log In.
3. The demo's Enter Code shows the code, filled in. Click Verify Code.

**Result**: the demo Overview opens on a filled-in month that ends in the current month, with US, Germany and Combined. A bar on every demo screen says it's sample data that resets on reload, with Back to Intro. No request goes to Supabase.

### DEMO-02 Demo screens keep changes until a reload

- **Session**: None.
- **Release**: Before public launch (#83).
- **Changes**: Nothing stored. The demo keeps its data in the page only.
- **Start**: the demo's Overview.
- **Automated in**: `demo.spec.ts`, for Budget and Transactions. Rules and Settings come with the second half of #83.

1. On Budget, change an amount and click Save Budget.
2. On Transactions, edit a row that needs review: give it a category and a label.
3. Go to Overview, then back to Transactions.
4. Reload.
5. On Transactions, split a row into two parts, then take the split away.
6. Edit a row with money in: select Reimbursement, choose a payment and save. Then select a row and add it to the trip Lake Weekend.
7. Select Income in the Type filter.
8. On Rules, add a rule. On Settings, add a category.

**Result**: each change shows as it would in the app, and stays while moving between screens. In step 3 the Overview's budget has changed, and one row fewer needs review. Step 4 starts the demo over, without the changes. In step 5 the row shows its two parts, then needs review again. In step 6 the payment says what was paid back. In step 7 the address stays in the demo's folder, as it does after a click on Germany or Combined. Settings has no Data section. Budget and Transactions also open by their own addresses, and fit a phone. In a month outside the sample data, Transactions says which months there are and links to the newest one.

### DEMO-03 Sample import and review in the demo

- **Session**: None.
- **Release**: Before public launch (#84).
- **Changes**: Nothing stored. The demo keeps its data in the page only.
- **Start**: the demo's Overview, desktop width.
- **Automated in**: `demo.spec.ts`.

1. Go to Import and click Import.
2. Click Import Again, then Import.
3. Go to Overview and click the line about rows that need review.
4. In the group HARBOR LANE BISTRO, which is open, select Dining and click Accept 5 Rows. Go to Overview, then to Budget, and open Dining.
5. Reload, go to Review Inbox and click Possible Transfers. Reload again, then click Merchants.
6. In the group HARBOR LANE BISTRO, select Personal and click Accept. Click Add Rule..., then Save Rule. Then click Undo.
7. Reload. In Possible Transfers click Mark as Transfer, in Possible Duplicates click Dismiss, and in Reimbursements click Choose Payment.

**Result**: Import lists the household's four statements, and there's no way to add a file of one's own. Step 1 reports the newest days as new and the rest as skipped. Step 2 reports no new row. Step 3 opens the Review Inbox. In step 4 the group leaves the inbox, and its five rows are in Spent and under Dining. In step 5 the second reload opens Possible Transfers again, and the address stays in the demo's folder. In step 6 the inbox offers a rule for the shop, says that it applies to future imports, and deletes it again with Undo. From the start each tab has something in it, all from the month before the newest: a card row with only a removed number in No Merchant, a move to savings, a coffee charged twice, and money back from a friend. In step 7 the first two leave their lists, and the third opens the payments to choose from. If a change fails on an unexpected fault, the demo says that it stopped working, and never that a server can't be reached. A failed import has its own message, as in the app. Both screens also open by their own addresses, and fit a phone. On a touch phone, Import says to open the demo on a laptop to import the sample statements.

### DEMO-04 Demo log out

- **Session**: None.
- **Release**: Before public launch (#82).
- **Changes**: Nothing stored.
- **Start**: a demo screen, after changing something in DEMO-02.

1. Click Log Out.
2. Log in to the demo again.

**Result**: step 1 opens the demo's Log In. After step 2, the demo is back at its starting data.

### PUB-03 The demo on the intro

- **Session**: None.
- **Release**: Before public launch (#85).
- **Changes**: Nothing.
- **Start**: `/`, desktop width, then phone width.

1. On a desktop, look at the demo window on the intro.
2. Click Open Full Screen in the window, then Back to Intro.
3. On a phone, click Try the Demo.

**Result**: on a desktop, the window shows the demo Overview, not its log in. Open Full Screen opens the demo's Log In, and Back to Intro returns to `/`. On a phone, the intro shows no window, and Try the Demo opens the demo's Log In full screen.

## Waiting for their tickets

These go-live features aren't built yet. Each ticket adds its flows here when it's built.

| Ticket | What it adds | Flows it adds |
| --- | --- | --- |
| #64 | Last backup dates on Settings | When a backup was last tried, and when one last worked |
| #66 | Delete All Data on Settings | Delete all with `DELETE` and a fresh code, a wrong code, and the empty screens after |
