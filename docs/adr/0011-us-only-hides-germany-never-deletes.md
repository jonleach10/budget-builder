# US Only hides Germany and never deletes it

Decided: 2026-12-15

An owner who banks only in the US shouldn't see a Germany budget, a Combined view, Commerzbank accounts or Germany in the screens' text. One setting, `countries` on `settings`, holds `us-only` or `us-and-germany`, and every screen reads it once per request. US Only hides Germany's views, accounts and rows; it deletes nothing and changes no stored row, so switching back to US and Germany shows them all again, with their locked rates and categories as they were. A stale `?view=germany` or a remembered German account falls back as a missing one does, and a Commerzbank statement is refused at import, because storing rows the owner can't see would be a surprise later. A Chase row bought abroad isn't German, so it still shows its euro amount.

The owner is asked once, at first log in, before any screen opens, and can switch in Settings after. Null means not asked yet. The migration that adds the column fills in `us-and-germany` for every owner who already has a German account, so they are never asked and nothing changes for them.

**Considered options:** deleting or archiving Germany's rows on the switch was rejected: it's a one-way door for a setting that should be cheap to change, and raw bank text is gone after import, so deleted rows couldn't be rebuilt without the original files. A setting per screen, or one per account, was rejected as more to keep in step for no gain: the owner banks in a country or doesn't. Working the choice out from whether a German account exists was rejected because a new owner has no accounts yet, and an owner with a German account may still want it hidden.
