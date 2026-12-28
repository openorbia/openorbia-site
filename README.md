# openorbia-site

Source for https://www.openorbia.com: a static site in `public/`, Cloudflare Pages Functions in `functions/` (shared code in `lib/`) and a D1 database.

## Pages and API
- `/` homepage: waitlist form and the "This week's launches" section
- `/tools/` all tools: the one directory, searched, filtered and sorted on the server (`lib/tools-page.js`). A tool launches on the homepage for one week of voting, then lives here for good: once a week closes, each of its launches gets a directory entry (`public/assets/tools.js` and `data/free-facts.json`), and `test/launched-in-directory.test.js` fails while one is missing. `/launch-list/` (the old Launch List) answers 301 to `/tools/` with the same query (`functions/launch-list/index.js`)
- `/launches/` this week's leaderboard (a countdown before launch day) and `/launch/<slug>/` one page per launch
- `/api/launches` (JSON for the homepage), `/api/vote` (upvotes), `/api/waitlist`
- `/admin/` and `/api/admin/` the admin dashboard, for allowlisted admins only (see Admin dashboard below)

## Deploy
The site is deployed with wrangler (direct upload); the Cloudflare project is not connected to Git. GitHub Actions runs it (`.github/workflows/`):
- Every pull request: tests, `seed:check`, a secret scan (Gitleaks); a pull request from a branch in this repo also deploys a preview to `pr-<number>.openorbia.pages.dev`.
- A merge to main **deploys to production automatically** (since 2026-12-03, the founder's decision), after the tests: merging is the approval. See "Deploy to production" below.
- Database migrations and seeding stay manual (below). One-time GitHub and Cloudflare settings are in `SECURITY-SETUP.md`; how to report a problem is in `SECURITY.md`.

### Static pages (the free plan's daily limit)

Pages that are the same for every visitor (every tool page, comparisons, "best" lists, alternatives, guides, the map, FAQ, about,
privacy and the other info pages) are built into `public/` at deploy by `npm run build:static`, and `public/_routes.json` keeps them
away from Pages Functions. On Cloudflare's free plan only Functions requests count against the daily limit (about 100,000); static
files are free and unlimited. The list, and why each other page stays live, is in `lib/static-pages.js`. The generated files are in
`.gitignore`; `npm run build:static -- --clean` removes them. A claim page is at `/claim/<slug>/` so `/tool/` can be all files.

### Deploy to production
Production changes when a pull request is merged to `main`: the **Deploy** workflow runs on the push to `main`, and nothing is deployed from any other branch. Merging is the approval, so nothing is merged without Khaja's say-so.
1. Merge the pull request to `main`. Wait for CI to be green first: a merge deploys at once.
2. The Production job runs the tests, then uploads with wrangler (`--branch main`) in the `production` environment. To redeploy by hand: GitHub → Actions → **Deploy** → **Run workflow**, branch **main**.
3. Open https://www.openorbia.com and check the change. To roll back, revert the pull request (the revert deploys by itself), or Cloudflare → Workers & Pages → openorbia → Deployments → Rollback for an immediate rollback.
The workflow refuses to run production from any branch other than `main`.
**Launch window:** no production deploys from 10 PM Sunday to 2 AM Monday, Central (two hours either side of a Launch Week opening; `lib/launch-window.js`, `scripts/check-launch-window.mjs`). A merge then fails the Production job with "Launch window" and stays merged but not live: after 2 AM, GitHub → Actions → **Deploy** → **Run workflow** on **main**. If it cannot wait, tick **override** in that form.
4. After the deploy, the **Verify the live site** job (the same workflow) waits for the edge servers, then runs `scripts/check-live.mjs` and `scripts/audit-live.mjs` (every page in the sitemap: status, title, description, canonical, one h1, image alt text, every internal link and image). It only reads, and opens an issue if something fails; it never deploys or changes anything. Run the audit yourself with `node scripts/audit-live.mjs`.
5. Between deploys, `.github/workflows/live-watch.yml` runs the same `scripts/check-live.mjs` every 6 hours and checks that openorbia.com still redirects to https://www.openorbia.com/ (a Cloudflare redirect rule, set in the dashboard). On a failure it opens one "Live site watch" issue, or comments on the open one; when the site passes again it closes it. It only reads. Start it by hand from the Actions tab to check the site now.
5b. Every hour, `.github/workflows/d1-budget.yml` (`scripts/d1-budget.mjs`, `lib/d1-budget.js`) reads how much of the free plan's daily D1 allowance (5 million rows read for the whole account, reset at 00:00 UTC) is used today. At 50% it opens a "Database use high on <date>" issue; at 60% it comments that merges wait for the reset. While it is at 50% or more, the live watch and the deploy check read only an evenly spread sample of 40 sitemap pages (`SITEMAP_SAMPLE`), and the audit checks only links to files, which never read the database.
6. When the live checks pass, the same Verify job tells search engines which pages changed, with [IndexNow](https://www.indexnow.org/documentation) (`scripts/indexnow.mjs`): pages added to or removed from the sitemap since the last successful deploy, and tool pages whose facts were rechecked. One request to `api.indexnow.org` reaches Bing, Yandex and the other participating engines. Unchanged pages are never sent, as IndexNow asks. The key is public by design, in `public/<key>.txt`; a refusal shows in the run but never fails the deploy. After a site-wide change (like the move to www), run **IndexNow: submit every page** from the Actions tab once.

By hand from a computer (needs `CLOUDFLARE_API_TOKEN` for the OpenOrbia account only):

    npm run deploy            # production: stamps the assets, runs the tests, then uploads (--branch main)
    npm run deploy:preview    # the same for the launch-day preview

`npm run stamp` (`scripts/stamp-assets.mjs`) gives every link to a file in `public/assets/` a version, `/assets/launch.css?v=<hash>`, in the static pages, in the imports between modules and in `lib/asset-versions.js` for the server-rendered pages. A changed file gets a new address, so browsers fetch it fresh: openorbia.com's Cloudflare "Browser Cache TTL" keeps `/assets/` files for 4 hours whatever `public/_headers` says. `test/assets.test.js` fails when a version is out of date, so `npm run deploy` stops before uploading. Every Monday, `.github/workflows/close-week.yml` adds the launches of the week that closed to the directory (`npm run close:week`, `scripts/close-week.mjs`, facts copied from `data/launches.json`) and opens a draft pull request that lists any test still needing a person's call. After adding tools, `npm run fetch:logos` downloads the logos of tools owned by an organization into `public/logos/`. Then `npm run build:og` draws the share card of each new or changed tool (`public/og/tool/<slug>.jpg`, needs Playwright); a tool without a current card simply shares the site's own image (`lib/og-cards.js`).

After adding or rewording tools, `npm run build:vectors` (`scripts/build-vectors.mjs`, needs Playwright's Chromium) rebuilds `public/assets/tool-vectors.js`, the ready-made meaning vectors behind "Search by meaning" on `/tools/` (`public/assets/ai-search.js`). Until then, visitors' devices read the changed tools themselves; `test/ai-search.test.js` fails once more than 25 are out of date.

Security headers (Content Security Policy and others) come from `lib/security-headers.js`, sent by `public/_headers` for static files and by a `_middleware.js` in each `functions/` folder. Pages have no inline scripts, so the policy can forbid them: put page scripts in `public/assets/`.

- D1 database `openorbia-db`, bound as `DB` in `wrangler.toml`
- Secret `VOTE_SECRET` (any long random string; voting answers 503 without it):
  `npx wrangler pages secret put VOTE_SECRET --project-name openorbia`
- Secret `BREVO_API_KEY` (optional): a Brevo API key. With it, each new waitlist signup that passes the Turnstile check gets a welcome email from launch@openorbia.com (`lib/email.js`); without it signups still work and no email is sent. The waitlist only accepts posts from our own pages and allows 5 signups an hour per visitor; a signup without JavaScript (no Turnstile token) is saved but gets no email, so the form cannot be used to send email to strangers. launch@openorbia.com must be a verified sender in Brevo:
  `npx wrangler pages secret put BREVO_API_KEY --project-name openorbia`
  The same key is also a GitHub repository secret, `BREVO_API_KEY` (Settings → Secrets and variables → Actions), for the Monday launch-day email (`.github/workflows/launch-day-email.yml`). If you change the key, change it in both places.
- First time on a database: `npm run db:schema:remote` (safe to re-run)
- Database upgrades (lib/migrations.js) can run from GitHub instead of a computer: Actions → **Database upgrade** → Run workflow. Mode `check` is read-only; mode `apply` first saves a D1 Time Travel restore point and prints the restore command. A migration that rebuilds tables also needs confirm set to `rebuild`. It checks by itself every Wednesday and opens an issue when an upgrade is waiting.


### Restore the database

D1 keeps 30 days of history (Time Travel), so lost or damaged data can be put back to any minute in that window. Steps: [docs/restore-database.md](docs/restore-database.md).

### Preview environment
Every deployment that is not `--branch main` (for example `npx wrangler pages deploy --project-name openorbia --branch launch-day`) is a preview. Previews have their own D1 database, `openorbia-db-preview`, bound in `wrangler.toml` under `[[env.preview.d1_databases]]`, and their own `VOTE_SECRET` (`npx wrangler pages secret put VOTE_SECRET --project-name openorbia --env preview`), so voting, clicks and signups on a preview never touch the live data. Production keeps `openorbia-db`. There is no `BREVO_API_KEY` on previews, so they send no email.
- Set it up or bring it up to date: `npm run db:schema:preview` then `npm run db:migrate:preview`.
- Fill it with the three sample launches in a launch week that is open now (voting works until Sunday 11:59 PM Central): `npm run seed:preview`. For a week that has already closed, so the final results page can be tried: `node scripts/seed-launches.mjs --remote --db openorbia-db-preview --include-samples --no-images --sample-date last-week --yes`. The options only ever change entries marked `"sample": true`.

## Launch Week
`data/launches.json` holds the real launches only. The three placeholders are in `data/launches.samples.json` (every entry `"sample": true`, images in `test/fixtures/launches/<slug>/`, never deployed). They load only with `--include-samples`, which `npm run seed:local` and `npm run seed:preview` add. The live database (`openorbia-db`) never gets one: `seed-launches.mjs` refuses `--include-samples` there. The lineup on `/launches/` and the homepage shows exactly the launches seeded for the week, however few, with nothing added to fill it.

#### Audiences

Each launch is ranked in one audience: `biz` (Small businesses), `job` (Job seekers), `sec` (Security teams) or `dev` (Developers),
from `CATEGORIES` in `lib/launch-data.js`. The Launch List keeps its own three categories (`public/assets/tools.js`), where Developers
is a browse audience. A live database made before `dev` existed rejects it until the migration `launches.category allows dev` has
run. That migration rebuilds the `launches` and `votes` tables, so run it only **between weeks, when no voting is open**, and before
deploying code or adding a `"category": "dev"` launch to `data/launches.json`. Until then, one `dev` row would stop every new launch
from loading itself, because they are inserted in one batch.

#### Launch Week checklist: from a maker's assets to a live launch

One maker at a time, in this order. Don't skip a step.

1. **Assets received.** The maker sent the checklist items (logo 512px square, tagline up to 60 characters, 2 to 3 sentence description, 3 to 5 screenshots, website and source links, name and handles, maker story), by email or through `/submit/`. Put the image files in `public/launches/<slug>/`: `logo.png`, then `shot-1.png`, `shot-2.png` and so on.
2. **Entry drafted.** Paste the email into a text file and run `npm run launch:draft -- --email <file>`. For a `/submit/` row, run `npm run launch:draft -- --submission <file.json> --id <n>`, using the output of `npx wrangler d1 execute openorbia-db --remote --json --command "SELECT * FROM submissions WHERE id = <n>"`. The draft goes to `.ops-cache/launch-drafts/<slug>.json` (gitignored), never with the maker's email address. Fix everything under "Still to do" in the draft: write an `alt` for each screenshot, and add `--week 2` or `--week 3` for a later week.
3. **Facts confirmed with the maker.** Check the free facts (`freeTier`, `cardRequired`, `dataLocation`, `setup`, `catch`) against the tool's official docs and confirm them with the maker. Only then add `lastChecked`. Add the reviewed draft with `npm run launch:draft -- --add .ops-cache/launch-drafts/<slug>.json`. Then `npm run launch:check` must show PASS for the launch: fields, links, images (sizes, real format, alt text), date, facts and listing. `npm run seed:check` must pass too.
4. **Seeded on preview.** Open a pull request with the entry and its images (the preview deploys at `pr-<number>.openorbia.pages.dev`), and run `npm run seed:preview`. Check the launch page and `/launches/` on the preview.
5. **Founder approves.** Khaja reviews the preview, then approves the merge and the production deploy, which is needed for the images.
6. **Seeded live.** After the deploy is live, run the **Seed launches** workflow (GitHub → Actions → Seed launches → Run workflow, then approve it like a deploy), or `npm run seed:remote` on a computer signed in with `npx wrangler login` (live `openorbia-db`, real launches only). Re-seeding updates entries in place and never touches votes. `--prune` also removes launches deleted from the file, but only ones nobody voted for whose week has not started: a past or live week and every vote always stay.
   New launches also load themselves: after a deploy, the first request under `/launches/`, `/launch/` or `/api/` inserts every real launch from `data/launches.json` that the live database does not have yet (`lib/self-seed.js`, through the site's own D1 binding, so no Cloudflare login is needed). It never deletes, never changes a launch that is already there and never touches votes, so **edits** to an existing launch still need the seed step above.

### Free facts
Each entry in `data/launches.json` (and each Launch List row) can carry optional facts: `freeTier` (short text), `cardRequired` (`"yes"`, `"no"` or `"unknown"`, shown as "Not confirmed"), `dataLocation` (`"Runs on your computer"`, `"Your server"`, `"Vendor cloud"`), `setup` (`"Browser, ready to use"`, `"Desktop app"`, `"Install & self-host"`), `catch` (one honest line) and `lastChecked` (`YYYY-MM-DD`). Missing fields are simply not shown; never fill one in unless it is known. `"testedBy": "OpenOrbia"` adds the "Tested by OpenOrbia" badge and must only be set for tools we really tested. Shared code is in `public/assets/facts.js`.

The `facts` column is new, and `schema.sql` only creates missing tables, so an existing database needs `npm run db:migrate:local` / `npm run db:migrate:remote` once, **before** deploying code that reads it.

While no launch is scheduled, `/launches/` shows the Launch Week intro (countdown, how it works, makers confirmed, two buttons). Its date and the "Makers confirmed" count are in `lib/site.js`: change them there and redeploy. Once launches are seeded the page switches to the lineup and then the leaderboard by itself.

Voting opens at 12:00 AM Central on each launch's `launch_date`. A visitor gets one upvote per launch for the whole launch week. Visitors are told apart by an HMAC of IP address and user agent, salted with the launch week and `VOTE_SECRET`: only that hash is stored, never the IP or user agent, and there are no cookies. Vote requests are rate limited (20 per 10 minutes per visitor), same-origin and JSON only.

Voting closes at 11:59 PM Central on the Sunday of the launch week (the launch date plus 6 days, worked out on the Central clock, so a week with a daylight saving change still closes at 11:59 PM). `lib/voting-window.js` is the one source for these times and for every word the site uses about them (pages, emails, the homepage script through `/api/launches`, and the launch meta tags); `lib/vote.js` enforces the same instants. After that `POST /api/vote` answers 403 `voting_closed`, launch pages say "Final results", and `/launches/week-<n>/results/` lists the final ranks per category: launches with the same number of upvotes share a rank and are listed by name.

Where the winners come from: `/hall-of-fame/`, the homepage "Launch Week N winners" (`/api/winners`, `lib/home-winners.js`), `/launches/week-<n>/results/` and the winner badges all rank the same rows, live from D1: each week's launches (`launches.launch_week`) with their upvotes counted from the `votes` table, through `lib/results.js`. Nothing is typed in or recorded separately. A week appears once its close has passed, and its numbers stop changing because `lib/vote.js` refuses every vote after that instant; admin adjustments (`vote_adjustments`) never touch the public counts. Each Hall of Fame week says when voting closed, worded by `lib/voting-window.js`. To check that a closed week is final (read-only), for Launch Week 1, which closed at 05:59 UTC on Nov 30, 2026:
  `npx wrangler d1 execute openorbia-db --remote --command "SELECT COUNT(*) AS votes, SUM(v.created_at >= '2026-11-30T05:59') AS after_close FROM votes v JOIN launches l ON l.slug = v.launch_slug WHERE l.launch_week = 1"`

### Tool pages, filters and click counts
- Every listed tool is a row in `public/assets/tools.js` (`/tools/` and the `/tool/<slug>/` pages both read it). `data/free-facts.json` holds the same facts plus how sure we are; a test keeps the two in step. The "docs" facts (`paidDeps`, `sources`, `task`, `level`) come from each tool's official README and docs. A tool with `paidDeps.level: "required"` gets the "Needs paid service" label and is hidden by the "Runs free" filter.
- The `/tools/` filters live in the address bar, e.g. `/tools/?for=job&setup=browser&free=1&sort=new`: every tool shows unless `free=1` (Runs free); `sort` is `verified`, `new` or `az`.
- Tool links on `/tools/` and the tool pages are the tool's real address (so the tool gets a real link) and carry `data-tool="<slug>"`. When one is followed, `public/assets/click-beacon.js` sends `navigator.sendBeacon` to `POST /api/click {slug}`, which adds one to that tool's count for the day (table `clicks`: slug, Pacific day, count; no IP address, user agent, referrer or cookie; an unknown slug is a 404). `/go/<slug>` does the same count and then answers 302 to the repo: use it only in newsletters and email, where no script runs (`robots.txt` disallows it). The `clicks` table comes from `npm run db:migrate:remote`. Read the counts with:
  `npx wrangler d1 execute openorbia-db --remote --command "SELECT slug, SUM(count) AS clicks FROM clicks GROUP BY slug ORDER BY clicks DESC"`

### Submit a tool: paste a link
- `/submit/` starts with one link. `public/assets/submit-lookup.js` sends it to `POST /api/lookup` (`lib/lookup.js`), which reads GitHub's public REST API (`GET /repos/{owner}/{repo}`, no token) for a repository, or the page's `<title>`, `description` and `og:` tags for a website, and fills in the empty fields. The maker then answers three quick questions (open source or a real free plan, card, paid service), adds a name and email, and sends the form to `/api/submit` as before. Without JavaScript the whole form shows.
- What the lookup fills in is a starting point, never a checked fact: every submission is still checked against the official docs before it is listed.
- Lookup limits (tested in `test/lookup.test.js`): https only; no IP addresses, localhost, single-label or internal hosts; at most 3 redirects, each checked again; a 5-second deadline; at most 1 MB read (256 KB for an image, PNG/JPEG/GIF/WebP only, returned as a `data:` URL because the CSP allows no outside images); 20 lookups an hour per visitor; our own pages only. Nothing it fetches is stored.
- The `submissions` table has three new columns (`free_kind`, `description`, `image_url`). Run `npm run db:migrate:preview` / `npm run db:migrate:remote` **before** deploying code that writes them, or new submissions fail.

### Weekly data refresh
Every Wednesday, `.github/workflows/link-watch.yml` reads every page in the live sitemap and checks each link to another website once (`scripts/check-links.mjs`; try it with `node scripts/check-links.mjs --pages 20`). Dead links (404, 410, or a site that no longer exists, twice a few minutes apart) go into one open issue, "Dead-link watch", which it updates each week and closes when none are left. Bot checks, rate limits and timeouts are listed folded away, not as dead. It never edits a listing.

Every Monday, `.github/workflows/refresh-data.yml` counts the GitHub stars of the listed tools again (`npm run fetch:stars`), rebuilds the pages that show them (`npm run build:home`, `npm run stamp`), runs the tests and opens a pull request with the difference (nothing when nothing changed). It never merges and never deploys. The repository setting "Allow GitHub Actions to create and approve pull requests" must be on; a pull request opened by the workflow does not start CI by itself, so close and reopen it to run the usual checks before merging.

### Weekly source check
Every Monday, `.github/workflows/source-check.yml` re-reads all official pages cited in `data/free-facts.json` (`sources`) and compares them with the last saved copy. The copies are kept in the GitHub Actions cache, never committed: the workflow reads the repository (`contents: read`) and can only open issues (`issues: write`). GitHub README and docs links are read as the raw file, so stars and commits do not count as changes. When a line that mentions pricing, free tiers, cards, plans or licenses changed, or a source link answers 404, it opens an issue listing what each page now says and no longer says (page text in code formatting, so it can't @mention anyone; cut below GitHub's size limit); then update that tool's facts and `lastChecked`. It never edits a listing. Every run saves the new snapshots before opening the issue, and puts the full report in the run summary. Scheduled runs only happen once the workflow is on `main`; it can also be started by hand from the Actions tab.
- Polite: it reads each host's `robots.txt` first and skips (and lists) pages it disallows, sends one request at a time per host, names itself `OpenOrbiaSourceCheck/1.0 (+https://www.openorbia.com/how-we-check/)`, and fetches nothing when the last saved run is under 6 days old, manual runs included. A Thursday run only restores the cache, because GitHub removes cache entries unused for 7 days.
- Run it locally: `npm run check:sources` (saves snapshots to `.ops-cache/source-snapshots.json`, gitignored), `node scripts/check-sources.mjs --dry-run` (saves nothing), `--only <name>` for one tool.
- Code: `lib/source-check.js` (tested in `test/source-check.test.js`) and `scripts/check-sources.mjs`. No dependencies and no API keys.

## Local development
    cp .dev.vars.example .dev.vars
    npm run db:schema:local
    npm run seed:local
    npm run dev          # http://127.0.0.1:8788, serves public/ plus the sample images from test/fixtures/

`npm test` runs the tests (Node 22.5 or newer, no dependencies to install).

## See signups
D1 → openorbia-db → Console:
SELECT * FROM waitlist ORDER BY created_at DESC;

## Admin dashboard
`/admin/` shows launches, rankings, vote records, voting analytics, administrative vote adjustments and the audit log. The page is `lib/admin-page.js` with `public/assets/admin.js` and `admin.css`; the API is `/api/admin/*` (`lib/admin-api.js`).

**Who can get in.** Every admin request is checked on the server (`lib/admin-auth.js`): the Cloudflare Access token in the `Cf-Access-Jwt-Assertion` header must have a valid RS256 signature from your Access team, the right audience and issuer, and must not be expired, and its email must be on the `ADMIN_EMAILS` allowlist. If any setting is missing, nobody gets in. So a route that Access doesn't cover by mistake is still closed.

**Votes stay honest.** Visitor votes are never inserted, changed or deleted by the admin area, and the public pages still count the `votes` table only. An adjustment is a separate row in `vote_adjustments` with a required reason (10 to 500 characters), the admin's email and a time. Each one is logged in `admin_audit_log` in the same transaction. Mistakes are undone by marking the row reverted, with its own reason, and never by deleting it. The dashboard shows visitor votes, adjustments and the combined figure side by side. Adjustments don't appear on public pages.

**Adjusting votes** (the page that opens first): tick one or more launches (Week 1 is selected to start with), enter the number of votes (it starts at 40) and a reason, then check the review and confirm. A bulk adjustment is one transaction: every launch gets its own row and audit entry, all sharing a batch id, or nothing is written. Each launch's page has the same form for that launch alone. In the history, **Revert** undoes one row and **Revert batch** undoes every active row of a bulk adjustment. Each needs a reason.

**One-time setup** (in the Cloudflare dashboard; nothing here is a secret, but keep the admin emails out of this public repository):
1. Zero Trust → Access → Applications → add a self-hosted application covering `www.openorbia.com/admin`, `www.openorbia.com/api/admin`, `openorbia.com/admin` and `openorbia.com/api/admin` (the site is served on www, so the www paths are the ones that matter; after each deploy `scripts/check-admin-access.mjs` checks them). To try it on previews, also cover `*.openorbia.pages.dev/admin` and `*.openorbia.pages.dev/api/admin`. Add a policy that allows only the admin emails. Docs: [Self-hosted public application](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/).
2. Copy the application's **Application Audience (AUD) tag** and your team domain (`<team>.cloudflareaccess.com`). Docs: [Validate JWTs](https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/).
3. Workers & Pages → openorbia → Settings → Variables and Secrets, for **Production** and again for **Preview**, add `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and `ADMIN_EMAILS` (comma-separated) as type **Secret**. Plain-text variables set in the dashboard are ignored, because `wrangler.toml` declares `[vars]`; secrets still reach the functions, and this keeps the admin emails out of the repository. Redeploy afterwards: settings only apply to new deployments. Never set `ADMIN_DEV_EMAIL` there. Docs: [Pages environment variables](https://developers.cloudflare.com/pages/functions/bindings/#environment-variables).
4. Create the two new tables, on the preview database first, then on the live one once it is approved. The migrations only add tables and indexes:

       node scripts/migrate.mjs --remote --db openorbia-db-preview --dry-run   # read-only: lists what would be applied
       npm run db:migrate:preview
       node scripts/migrate.mjs --remote --dry-run                             # read-only, live database
       npm run db:migrate:remote

   They must run before the code that uses them is deployed. Until they run, the admin pages answer with an error, and the public site is unaffected.

**Locally:** add `ADMIN_EMAILS=you@example.test` and `ADMIN_DEV_EMAIL=you@example.test` to `.dev.vars`, then `npm run db:migrate:local` and `npm run dev`, and open http://127.0.0.1:8788/admin/. `ADMIN_DEV_EMAIL` only works when the request is to localhost.

**Suspicious-pattern checks** (Voting analytics): bursts of 5 or more votes for one launch within a minute, launches with 10 or more votes that got at least half of them in one hour, voter hashes that upvoted most of a week's launches, votes stored outside the voting window, and duplicate rows (which the primary key prevents). The voter hash is a week-salted HMAC and no IP is stored, so these checks point at things to review by hand. They prove nothing on their own, and nothing is removed automatically (see How voting works).

**Launch Week board and Site switches** (`#week`, `#site`; `lib/site-settings.js`). Live without a deploy, within a minute:
- **Hide / Unhide** a launch: it leaves its page, the week lists, the ranking, voting, the feeds and the sitemap; every vote is kept. A reason is required and logged.
- **Announcement bar** on every page (tag, message, link to a page on this site or an https address), read by `public/assets/nav.js` from `GET /api/site`.
- **Pause** voting, submissions, "Need help?" messages or "Did this work for you?" notes: that form's API answers 503 with a plain message.
- **Draft entry** for a booked submission: a `data/launches.json` starting point (never the maker's email) with what is still missing. A launch still goes live only through a merged entry with facts checked against the docs.
Needs the `site_settings` table: after merging, run Actions -> **Database upgrade** (apply). Until then everything stays on and nothing can be saved. During a D1 outage the pages fall back to `data/launches.json` and cannot see the hidden list.

## Launchpad Boost (off by default)

A 7-day homepage spotlight, labeled Promoted (`lib/boost.js`). Nothing shows unless `BOOST_ENABLED` is `1`. Before switching it on:
change the "No paid placement" wording across the site, terms and privacy pages; run `npm run db:migrate:remote`; set the secrets
`STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`; and add a Stripe webhook for `https://www.openorbia.com/api/webhooks/stripe`
(events `checkout.session.completed` and `checkout.session.async_payment_succeeded`).
