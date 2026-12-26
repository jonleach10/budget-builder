# A split row keeps its parts in a table of their own

Decided: 2026-12-26

One bank charge can hold several purchases, such as an app store's bill or a supermarket's. **Splitting** it gives the row the type Split and stores its **parts** in `transaction_parts`: each has an amount, a category or Personal, and a name if the owner gives it one. The bank row keeps its amount and its fingerprint, and the figures count the parts in its place.

A part can belong to a trip of its own, so the split row has none. Splitting a row that's in a trip hands the trip to its parts, and taking the split away gives it back if all parts share it. While the parts differ in trip or trip category, an edit has to name each part's own, and a part always names both or neither. Anything else is refused, because it would drop them without a word.

Parts always add up to their row, to the cent. `set_split` is the only way the app writes them, and replaces them whole; only a part's trip can be changed in place. The database also checks every save as it ends, whoever made it: a split row has two or more parts, all with its sign, that add up to it, and any other row has none. The check leaves out the secret key alone. A restore sends rows and parts in separate requests, so the first ones can't add up yet, and it checks the file before it writes anything.

A part has only its amount in the row's own currency. Its USD amount is worked out from the row's saved one each time, and never stored, so the two can't disagree.

**Considered options:** child rows in `transactions` were rejected, because a query that forgets them counts the charge twice, and so would every older version of the app. A list inside the row was rejected, because the database couldn't protect a part's category, or later its trip. Keeping a split row as Spending with no category was rejected, because that's how a row in review looks, and accepting its group would give the whole charge a category.

The first version leaves out a payment that somebody paid back: it can't be split, and a split one can't get a reimbursement. The cost is one more backup format: `data.json` becomes version 4. Removing splits again would lose every part's name, amount, category and trip, because nothing else holds them.
