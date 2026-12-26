# Savings balances the owner enters live in a table of their own

Decided: 2026-12-26

Chase's files carry a running balance, and Commerzbank's carry none. So the owner can enter what a savings account held at the end of a day, and the app works out every other day from that balance and the account's rows. `savings_balances` holds one balance per account and day, in the account's currency, with any sign. Entering a day again replaces it.

A balance isn't a row of the bank's. Kept apart, it can be corrected or deleted without touching bank data, an import never meets it, and no total can count it as money that moved.

**Considered options:** writing the balance onto a transaction was rejected, because the owner may enter a day with no row, and bank columns are locked. One balance on the account was rejected, because a second entry would throw the first away, and the closest one gives the best month-ends. Refusing a future day in the database was rejected, because its clock is on another day than the owner's for an hour or two each night: the app refuses it.

The cost is one more backup format: `data.json` becomes version 5. An account with a balance entered can't be deleted until the balance is. Removing the table would lose every balance entered, because nothing else holds them.
