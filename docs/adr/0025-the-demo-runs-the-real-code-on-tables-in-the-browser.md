# The demo runs the real code on tables in the browser

Decided: 2027-01-01

The public demo is an app of its own in `demo/`, built to static files. It shows the app's own screens, and what fills them is the app's own code: the same readers, calculations and import. In place of the database they get a small client that answers from arrays in the visitor's browser. The sample data is a made-up household's bank statements, which go through the real import each time the demo starts. Nothing is stored, so a reload starts over, and there's no login service, database or secret behind it.

The client knows only the calls that the demo's screens make, and anything else fails at once. Tests give the same rows and files to the real schema on Postgres and compare the results, so a change to the schema or to a query shows up there, not in the demo.

**Considered options:** writing the demo's own version of each read and each change was rejected, because it would drift from the app without anyone noticing. Postgres itself in the browser was rejected, because it would add about 15 MB of files, before compression, to a demo that has about 1 MB. A demo inside the real app, as first planned, was dropped, because it would have waited for the real app to go live and shared its address.

The cost is that the import's database function is written a second time, by hand, and so will be each other one the demo comes to need. The comparison with Postgres is what keeps them honest.
