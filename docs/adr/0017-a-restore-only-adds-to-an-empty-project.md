# A restore only adds rows, to an empty project

Decided: 2026-12-24

A backup is loaded by a script the owner runs from a terminal, through Supabase's API, with the new project's secret key. That key can do anything in the project it belongs to. The worst mistake is running the script with the live project's key.

So the script can only add rows. It counts every table first, and stops if any holds a row, whoever owns it. It shows the last four letters of the project's ID, asks, then counts again before its first write. It only inserts, so even a write that got past those checks would fail on a row that's already there, and never change it.

Each API request is its own transaction, so a failure can leave part of a backup behind, such as one side of a transfer pair. The script doesn't clean that up. It says the project can't be used, and to delete it and start again with a new one. Until then a second run refuses, because the project holds rows.

**Considered options:** undoing a failed restore by deleting what was written was rejected. The backup's rows have the same IDs as the live project's, so that code, run by mistake against the live project, is the one thing that could delete them. One database function that loads everything or nothing was rejected, because it's a migration, and it would leave a way to write any row in the live project for something needed once or twice. Carrying on where a failed run stopped was rejected, because it means allowing a project that holds rows. The cost of the choice is that a dropped connection partway costs the owner a new project, about ten minutes.
