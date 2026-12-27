# Scheduled agent tasks

These run as scheduled tasks on the founder's Claude account (claude.ai/code), not in GitHub Actions. They are listed here so that
any of them can be recreated in minutes if the session they run in is archived or lost. Each one only drafts or prepares: it never
sends an email, merges, deploys or changes a setting (CLAUDE.md). Contact details and email thread ids are kept out of this file on
purpose; tasks find them in Gmail and in the private Maker Tracker.

Times are US Central. Every date given to a maker comes from the site's own clock, never typed by hand:

```sh
node -e "import('./lib/time.js').then(m => console.log(m.weekdayLabel(m.assetDeadlineAt('2027-01-18'))))"   # Monday, Jan 11
```

Assets (a square logo of 512 px or more, and 3 to 5 screenshots of 1280 × 800 or more) are due the Monday a week before a Launch
Week opens (`assetDeadlineAt` in `lib/time.js`).

## Recurring

| Name | When | What it does |
|---|---|---|
| OpenOrbia inbox triage | Tue, Thu, Sat 12:47 | New mail since the last run: drafts replies (at most 5) in the founder's style and signature; checks listing-update claims against the tool's official page and opens one fix PR per tool; checks new submissions and says which Launch Week has room; counts spam. |
| Weekly SEO engineer | Wed 14:23 | Runs `scripts/audit-live.mjs`, reads the audit, backlink and link-watch issues, prepares at most 3 draft PRs, suggests the next 5 directories; on the first Wednesday of a month asks for the Ahrefs and Search Console numbers. |
| Launch asset reminders | Thu 13:37 | For the Launch Week opening 11 days later (assets due the following Monday): drafts a reminder for each maker who was told that week, whose tool is not in `data/launches.json` and who has not sent assets. Lists any whose assets arrived; a checked entry waiting for them is on a `pending-launch-<slug>` branch. |
| Day-before launch drafts | Sun 15:17 | Drafts a "you launch tomorrow" note for each maker of the week opening on Monday: voting window, launch page, maker kit, Live badge. |
| Launch-day and results drafts | Mon 06:43 | Drafts "you're live" notes for the new week (with the request to put the Live badge on their own site), and results notes for last week (place as the results page shows it, winner badge for places 1 to 3, the "Featured on OpenOrbia" badge for everyone). |

## One-time

| Name | When | What it does |
|---|---|---|
| Token renewal reminder | 2027-05-17 | Reminds the founder to renew the Cloudflare and GitHub tokens before they expire (SECURITY-SETUP.md), without reading them. |

One-time tasks for a single launch or merge run are not listed: they end once they have fired.

## Pending launches

A launch whose facts are checked but whose maker has not sent a logo and screenshots yet waits on a branch named
`pending-launch-<slug>`, with its entry already in `data/launches.json`. When the assets arrive: add them under
`public/launches/<slug>/`, set `logo_url` and `screenshots`, run `python scripts/make-logo-thumbs.py`,
`npm run launch:check -- --ci` and `npm test`, and open the pull request from that branch.
