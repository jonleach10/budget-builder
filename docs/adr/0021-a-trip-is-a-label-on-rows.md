# A trip is a label on rows, with categories of its own

Decided: 2026-12-26

A trip collects rows from any month and either country, such as flights paid in spring for a summer trip, and has a total of its own. A row names at most one trip, and at most one of that trip's **trip categories**, in two columns on `transactions`. Trip categories have nothing to do with the budget's categories: a hotel can be Travel in the budget and Lodging in the trip, and being in a trip changes no month and no budget.

A trip's total is in USD, from the USD amount each row got at import. A trip category can have a planned amount, also in USD, and no plan isn't the same as a plan of zero.

Deleting a trip deletes its name, categories and plans. Its rows stay as they were and leave it. Deleting a trip category leaves its rows in the trip without one.

**Considered options:** a table that joins rows to trips was rejected, because a row could then be in two trips, and two totals would count the same money. Using the budget's categories for trips was rejected, because each trip needs its own and they'd fill the budget. Dates on a trip were rejected, because flights are often paid for months before.

The cost is two more columns on every row, and one more backup format: `data.json` becomes version 3. Until an app is updated, its backup refuses to make a file on a database that has the new columns, and says that the app is older. Removing trips again would lose the trips, their plans and which rows were in them, because nothing else holds that.
