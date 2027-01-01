# Recurring charges are worked out, never stored

Decided: 2026-12-26

The Recurring page finds the merchants that charge every month or every year from the rows already stored, on each load. A series is one account and one **merchant key**, the same key that past categories and the Review inbox go by. No table holds a series, and no row is marked as part of one. So the page stays right after any edit, import or undo, and it needed no migration.

A charge is what the bank took. A split row is one charge at its whole amount, and a row in a trip or partly paid back counts whole too, because the page says what a merchant takes, not what a budget counts.

**Considered options:** a table of series, with the owner's choice to dismiss, confirm or rename one, was rejected for now. It needs a migration and a policy of its own, and it could only name a series by its merchant key, which is worked out too: if the key's definition changed, the choices would no longer match. Matching merchants more loosely than the key was rejected, because it can merge two merchants. Splitting one merchant's charges by amount was rejected, because every price change would then end one series and start another.

The cost is that a wrong match can't be dismissed, and a merchant whose text changes with every charge is never found. Neither is one that bills two things under one name, such as an app store, because two charges in a month aren't a monthly charge. The page reads about three years of rows each time, because a yearly charge that was missed has to stay in what's read long enough to be called stopped.
