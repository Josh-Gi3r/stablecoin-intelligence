# Migrations Archive

One-shot maintenance scripts that have already been executed against the
production database. They are preserved here for historical reference only —
**do not re-run** unless you fully understand what they do.

Three of them (`debug_featured.mjs`, `fix_featured.mjs`,
`check_and_fix_featured.mjs`, `insert_batch27.mjs`) were written against the
old TiDB/MySQL deployment and import `mysql2/promise`. They will NOT run
against the current Postgres deployment without modification, and `mysql2`
has been removed from the project's dependencies anyway. They remain here
as documentation of what changed at the time.

If you need to author a new one-shot migration:

1. Write it under this directory with a descriptive name.
2. Get it reviewed.
3. Run it once.
4. Leave it here for posterity. Don't put new scripts at the repo root —
   that pattern is what created this folder in the first place.
