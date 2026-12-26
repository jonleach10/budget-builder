# Delete All Data keeps what the next import needs

Decided: 2026-12-26

The owner can delete everything they imported or entered: transactions with their links and split parts, trips with their categories, savings balances, rules, budget amounts and FX rates. Accounts, categories, settings and the login stay, so they can import again straight away.

One database function, `delete_all_data`, does it in one step: all of it or none of it. The app can't promise that by itself, because each of its requests is saved on its own. The function runs as the owner's session, names the owner in every delete, and refuses a session without the authenticator code. Without that refusal, row-level security would hide every row, and the function would report success having deleted nothing.

It can't be undone in the app. The bank's rows can be imported again, but the owner's own work, such as each row's category, the rules and trips, comes back only from a backup, into a new project. The screen will ask for the typed word and a fresh code first. That protects the screen, not the database: a session with the code could always delete its rows one by one.

**Considered options:** keeping trips, the way categories are kept, was rejected, because a trip is about the rows being deleted. Keeping savings balances was rejected for the same reason: they'd be set against rows that are gone. Marking rows as deleted was rejected, because the point is that they're gone.

A new table has to be put on one of the two lists, kept or deleted, or a test fails.
