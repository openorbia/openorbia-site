# Restore the database

The site's data (votes, clicks, signups, submissions, launches) lives in Cloudflare D1. D1 keeps its own history,
called **Time Travel**: it is always on, costs nothing extra, and lets you put a database back to any minute in the last
**30 days** on the Workers Paid plan, or the last **7 days** on the Workers Free plan. There is nothing to set up and no
backup to remember. This page is what to do when data has been lost or damaged (a bad migration, a `DELETE` or `UPDATE`
without a `WHERE`, a broken seed).

Every command below is copied from Cloudflare's docs,
[D1 → Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/) (sections "Requirements",
"Retrieve a bookmark", "Restore a database" and "Undo a restore"), with `YOUR_DATABASE` replaced by our database names.
Time Travel always acts on the real database in Cloudflare, so these commands need no `--remote`.

| Database | Used by | In `wrangler.toml` |
| --- | --- | --- |
| `openorbia-db` | the live site | `[[d1_databases]]` |
| `openorbia-db-preview` | every preview deployment | `[[env.preview.d1_databases]]` |

## Before you start

- Run these on your own computer, signed in with `npx wrangler login` as the `openorbia` Cloudflare account. Wrangler
  3.4.0 or later is needed ("Requirements").
- **A restore overwrites the whole database in place.** Every vote, click and signup made after the moment you restore
  to is gone, and queries running at that moment are cancelled. Pick the latest moment that was still good, not an
  earlier "safe" one.
- Time Travel only works on databases on D1's production backend. Check once:

  ```sh
  npx wrangler d1 info openorbia-db
  ```

  The output must show `version: production`.

## 1. Find the moment to go back to

Work out when the damage happened, in UTC (the deploy log in GitHub Actions, or the time a command was run). Then ask
for the bookmark at a moment just before it:

```sh
npx wrangler d1 time-travel info openorbia-db --timestamp="2026-12-13T09:30:00+00:00"
```

A bookmark is D1's name for a point in the database's history. The command prints the bookmark and the exact restore
command for it. Running it without `--timestamp` gives the current bookmark: **write that down before restoring**, it
is your way back to "now".

## 2. Practise on the preview database first

The preview database has the same tables. If you have not restored before, or the moment is unclear, try the same
steps on `openorbia-db-preview` first, then check a preview deployment:

```sh
npx wrangler d1 time-travel restore openorbia-db-preview --timestamp=UNIX_TIMESTAMP
```

`UNIX_TIMESTAMP` is seconds since 1970 in UTC; `date +%s` prints the current one ("Notes").

## 3. Restore the live database

```sh
npx wrangler d1 time-travel restore openorbia-db --bookmark=BOOKMARK_FROM_STEP_1
```

or, by time:

```sh
npx wrangler d1 time-travel restore openorbia-db --timestamp=UNIX_TIMESTAMP
```

Wrangler asks `OK to proceed (y/N)`. When it is done it prints a line like
`↩️ To undo this operation, you can restore to the previous bookmark: …` — **copy that bookmark**.

## 4. Check, and undo if needed

Check the data the way the README does (README → Launch Week), for example:

```sh
npx wrangler d1 execute openorbia-db --remote --command "SELECT COUNT(*) AS votes FROM votes"
```

If the restore went to the wrong moment, restore again: to the "previous bookmark" from step 3 to undo it, or to
another bookmark from step 1. Restoring never deletes older bookmarks, so you can keep moving within the retention
window ("Bookmarks", "Undo a restore").

## Longer than 30 days

Time Travel only reaches back 30 days (7 on Free). Cloudflare documents an automatic export of D1 into R2 storage with
Workflows for longer history ([Export and save D1 database](https://developers.cloudflare.com/workflows/examples/backup-d1/)).
We don't run that: an export would be a second copy of the signup email addresses to look after. Never put an export
of this database in this repository.
