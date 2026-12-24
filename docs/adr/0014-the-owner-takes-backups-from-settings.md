# The owner takes backups from Settings

Decided: 2026-12-24

Supabase's Free plan makes no automatic backups, and Pro's cost is ruled out for this version. Rows can be rebuilt from kept bank CSVs, but categories, labels, rules, budgets and review decisions exist only in the database. So the owner takes backups by hand, with one button on Settings that downloads one zip: a CSV per table to read, and `data.json`, an exact copy to restore from.

The browser reads every table itself, straight from Supabase, with the signed-in session. Row-level security and the MFA requirement stay in force (see [ADR 0006](0006-one-owner-supabase-mfa-row-level-security.md)), no server function carries rows, and the file goes from the browser's memory to the owner's downloads and nowhere else.

A backup that isn't whole, or that mixes two states, is worse than none. The tables are read one after another, so an edit made meanwhile could leave a row naming a category the file doesn't hold, or half a transfer pair. So everything is read twice, one full pass after the other, with a count from the database between them. A file is made only when both passes hold the same rows and values, and as many rows as the count. Every value was then the same before and after one moment, and the file is what was stored at that moment. Any difference gives a message and no file. Rows are sorted only by columns the owner can't change, so reordering can't move a row between two pages.

One gap is left. A value that's changed after the first pass reads it, and changed back before the second does, looks as if it never changed. For a file to mix two states that way, an edit would have to be made and undone in between, in time with both passes. Closing it needs a database function that reads every table in one transaction, which is a migration.

Making a backup starts Supabase's browser client in the tab, and that client renews the login session for as long as the tab is open. App pages don't do that: their session is renewed when a page is requested. So the renewing is stopped however a backup ends, in [tabSession.ts](../../features/data/tabSession.ts). While a backup runs, it renews a session that's about to run out, as a page request does.

`data.json` is a stored format, because an old file has to stay readable. [backupFormat.ts](../../features/data/backupFormat.ts) defines it once, with a version, for the app that writes it and the script that restores it. A test compares it with the real schema, so a new table or column fails the build until the backup holds it.

**Considered options:** a server route that builds the file was rejected, because Vercel caps a response at 4.5 MB and the rows would pass through one more place. `pg_dump` from a terminal was rejected, because it needs the database password and a command line for something the owner should do often. A scheduled backup was rejected, because it needs a paid plan or a stored secret and somewhere to keep real bank text. Checking only that the file's rows fit together, such as that each category named is there, was rejected, because it misses an edit that leaves them fitting. The cost of the choice is that a backup is only as recent as the last click, and that each one reads everything twice.
