# Money paid back is linked to its payment

Decided: 2026-12-26

When someone pays the owner back, such as a friend for half a dinner, the bank shows two rows that know nothing of each other. The money in is a **reimbursement**: a type of its own, on money in only, with no category. A **link** in `reimbursement_links` says which payment it covers and how much of it. The linked part comes off that payment, in the payment's month and category. What no link uses counts as income in the month it arrives. Neither bank row changes: the counted figures are worked out from the rows and their links.

A link holds two amounts, because the two rows can be in different currencies: the part of the reimbursement that's used, and what comes off the payment. Both are worked out once, from the rates already saved on the rows, and stored with their currencies, so a rate never has to be looked up again. The database ties each currency to its own row, and refuses two unequal amounts in one currency.

`set_reimbursement` is the only way the app writes a link. It makes the row a reimbursement and replaces its links in one step, and it refuses parts that add up to more than the reimbursement or more than a payment. It runs as the owner's own session, so row-level security and the MFA requirement stay in force. That session could also write a link directly, past those sums. The app never does, and the calculations stop with an error if a payment would go below zero.

Changing a linked row's type, or hiding it, keeps the link, and the app ignores it meanwhile. Changing it back brings the figures back. Only choosing payments again, or deleting a row, removes a link.

**Considered options:** a category for reimbursements was rejected, because the payment would still show its full amount in its own category. Typing the money in as Spending with a link was rejected, because it could be counted twice and one that waits for its payment would have no name. One column on the row, naming the payment, was rejected, because one reimbursement can cover several payments, and going from a column to a table later would be a second migration. A database trigger that removes a link when a row changes was rejected, because an older version of the app, which knows nothing of links, has to keep working after a rollback.

The cost is a backup format of its own: `data.json` becomes version 2, and a version 1 file is restored with the code of its time, as [the restore steps](../restore.md#restore-an-older-backup) say. Removing all this again would lose which row paid back which, because nothing else holds it.
