# A restore only adds rows, to an empty project

Decided: 2026-12-24

A backup is loaded by a script the owner runs from a terminal, through Supabase's API, with the new project's secret key. That key can do anything in the project it belongs to. The worst mistake is running the script with the live project's key.

So the script can only add rows. It counts every table first, and stops if any holds a row, whoever owns it. It shows the last four letters of the project's ID, asks, then counts again before its first write. It only inserts, so even a write that got past those checks would fail on a row that's already there, and never change it.

A new Supabase project may give its secret key no access to the tables. The owner grants its role, `service_role`, `select` and `insert` on them by hand, in the new project alone, and takes both back at the end of a real restore. It isn't a migration, because that would leave the right in place on the live project for good. It has no `update` or `delete`, because the script needs neither.

A backup's format version goes up when the tables change, and the script reads only its own. An older file is restored with the last code that read its format, which the [restore steps](../restore.md#restore-an-older-backup) find in this repo's history.

By then the new project has today's tables, because the migrations ran before the script saw the file. A migration that fills in or changes rows ran on empty tables, so it never changes the older rows. A new column that can be empty is fine. A filled-in value stays empty without a warning, and a required column or a new rule on values stops the restore partway.

So the rule for a change to the format is that its pull request either works with those steps as written, or changes them, or teaches the script to read the format before. One order always works: a new project, the older code from step 3 on, its own migrations in step 4, the restore, then `git switch main` and step 4 again for the rest.

Each API request is its own transaction, so a failure can leave part of a backup behind, such as one side of a transfer pair. The script doesn't clean that up. It names the table it stopped at and the error's code, which hold no row data, and says to delete the project and start again with a new one. Until then a second run refuses, because the project holds rows.

**Considered options:** undoing a failed restore by deleting what was written was rejected. The backup's rows have the same IDs as the live project's, so that code, run by mistake against the live project, is the one thing that could delete them. One database function that loads everything or nothing was rejected, because it's a migration, and it would leave a way to write any row in the live project for something needed once or twice. Carrying on where a failed run stopped was rejected, because it means allowing a project that holds rows. The cost of the choice is that a dropped connection partway costs the owner a new project, about ten minutes.
