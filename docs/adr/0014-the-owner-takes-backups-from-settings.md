# The owner takes backups from Settings

Decided: 2026-12-24

Supabase's Free plan makes no automatic backups, and Pro's cost is ruled out for this version. Rows can be rebuilt from kept bank CSVs, but categories, labels, rules, budgets and review decisions exist only in the database. So the owner takes backups by hand, with one button on Settings that downloads one zip: a CSV per table to read, and `data.json`, an exact copy to restore from.

The browser reads every table itself, straight from Supabase, with the signed-in session. Row-level security and the MFA requirement stay in force (see [ADR 0006](0006-one-owner-supabase-mfa-row-level-security.md)), no server function carries rows, and the file goes from the browser's memory to the owner's downloads and nowhere else. A backup that isn't whole is worse than none, so each table's rows are compared with a count from the database taken before and after the read, and any difference gives a message and no file.

`data.json` is a stored format, because an old file has to stay readable. [backupFormat.ts](../../features/data/backupFormat.ts) defines it once, with a version, for the app that writes it and the script that restores it. A test compares it with the real schema, so a new table or column fails the build until the backup holds it.

**Considered options:** a server route that builds the file was rejected, because Vercel caps a response at 4.5 MB and the rows would pass through one more place. `pg_dump` from a terminal was rejected, because it needs the database password and a command line for something the owner should do often. A scheduled backup was rejected, because it needs a paid plan or a stored secret and somewhere to keep real bank text. The cost of the choice is that a backup is only as recent as the last click.
