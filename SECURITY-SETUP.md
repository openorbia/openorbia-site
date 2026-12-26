# Security setup: the settings only Khaja can change

The code and workflows in this repo do their part; these settings in GitHub and Cloudflare complete it. Do them in order, once.
Use only the OpenOrbia accounts (the openorbia GitHub account and the personal Cloudflare account), never an employer's.

## 1. Accounts
- [ ] GitHub (openorbia): Settings → Password and authentication → two-factor authentication on, ideally with a passkey or security key.
- [ ] Cloudflare: My Profile → Authentication → two-factor authentication on.
- [ ] Brevo: two-factor authentication on.
- [ ] Email account that receives launch@openorbia.com: two-factor authentication on (it can reset all of the above).

## 2. Cloudflare API token for GitHub Actions
- [ ] Cloudflare → My Profile → API Tokens → Create token → Custom token:
  - Permissions: **Account → Cloudflare Pages → Edit**
  - Account resources: **Include → the OpenOrbia account only**
  - TTL: an end date about 6 months out (put a reminder in your calendar to replace it)
  - **Account → D1 → Edit**, for the Seed launches workflow (`.github/workflows/seed.yml`), which loads launches into the live
    database. Add nothing else.
- [ ] GitHub → repo → Settings → Secrets and variables → Actions → New repository secret:
  - `CLOUDFLARE_API_TOKEN`: the token above
  - `CLOUDFLARE_ACCOUNT_ID`: from the Cloudflare dashboard (Workers & Pages → Account details)
- [ ] Revoke any older, broader Cloudflare tokens you no longer use, including any left in a computer's environment variables.

## 2b. Read-only Cloudflare token for the usage report

The usage report (`.github/workflows/usage-report.yml`) only reads, so it gets its own token, never the deploy token above. The hourly D1 allowance check (`.github/workflows/d1-budget.yml`) and the live checks in `live-watch.yml` and `deploy.yml` use the same token (Account Analytics: Read is enough for them).

- [ ] Cloudflare → My Profile → API Tokens → Create token → Custom token:
  - Permissions: **Account → Account Analytics → Read** and **Account → D1 → Read**. Add nothing else.
  - Account resources: **Include → the OpenOrbia account only**
  - TTL: an end date about 6 months out
- [ ] GitHub → repo → Settings → Secrets and variables → Actions → New repository secret:
  - `CF_READ_TOKEN`: the read-only token
  - `CF_ACCOUNT_ID`: the same account ID as `CLOUDFLARE_ACCOUNT_ID`
- [ ] GitHub → Actions → Usage report → Run workflow, to see the first report.

## 3. GitHub environments (deploy approvals)
- [ ] Settings → Environments → New environment `production`:
  - Required reviewers: **none**, on purpose. The gate is the pull request: since 2026-12-03 the Deploy workflow deploys production on every push to main (a merged pull request) after the tests, so main must stay protected and nothing is merged without your say-so (README.md, "Deploy to production"). The repository went public on 2026-12-14, which makes required reviewers available; an old reviewer rule came back into force then and was removed the same day to keep automatic deploys.
  - Deployment branches and tags: **Selected branches → main** only.
- [ ] Settings → Environments → New environment `preview` (no reviewers needed).

## 4. Protect main
Settings → Rules → Rulesets → New branch ruleset, target **main**, enforcement **Active**:
- [ ] Restrict deletions; Block force pushes
- [ ] Require a pull request before merging (required approvals: **0**, since you are the only maintainer and GitHub does not let you approve your own pull request)
- [ ] Require status checks to pass: **Tests**, **Secret scan**, **Analyze JavaScript**; also "Require branches to be up to date"
- [ ] Bypass list: leave empty (or add only yourself, for emergencies)

Result: no person or agent can push to main directly, and every change runs the tests and the secret scan first.

## 5. GitHub security features (free on public repos)
Settings → Advanced Security (or "Code security"):
- [ ] Private vulnerability reporting: **Enable** (possible since the repository went public on 2026-12-14; until it is switched on, SECURITY.md and security.txt point to email only)
- [ ] Dependabot alerts: **Enable**; Dependabot security updates: **Enable**
- [ ] Secret scanning: **Enable**; Push protection: **Enable** (blocks a push that contains a known key format)
- [x] Code scanning: `.github/workflows/codeql.yml` ("Analyze JavaScript") runs on every pull request, on main and weekly, free since the repository went public. It is a required check in the ruleset above, so it must keep running

Settings → Actions → General:
- [ ] Workflow permissions: **Read repository contents** (the workflows ask for more only where needed)
- [ ] Turn off "Allow GitHub Actions to create and approve pull requests"
- [ ] Fork pull request workflows: **Require approval for all outside collaborators**

## 6. Agents
- [ ] Give agents a fine-grained GitHub token for **this repo only**, with Contents: Read and write and Pull requests: Read and write, and an expiry. Never an account-wide token, and never the Cloudflare token.
- [ ] Agents work on branches and open pull requests; the ruleset in step 4 stops them from reaching main, and step 3 stops them from reaching production.

## 7. After the first deploy through GitHub
- [ ] Open the preview link on the pull request and check: the homepage loads with its fonts, the waitlist Turnstile check appears when needed, the Launch List filters work, a launch page loads, and the browser console shows no "Content Security Policy" errors.
- [ ] Optional: check the headers at https://securityheaders.com/?q=openorbia.com
- [ ] Only after a few weeks with no problems, consider HSTS preload (hard to undo, so it is not on by default).

## 8. Rate limit the MCP server at Cloudflare's edge
The server limits each IP address to 60 requests a minute itself (`lib/mcp.js`), but that check runs inside a Pages Function and
writes to the database. A Cloudflare rate limiting rule stops a flood before it reaches the site. The Free plan allows one such
rule, counted per IP over 10 seconds, matching on the path
([Cloudflare docs: Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/), availability table;
[Create a rate limiting rule in the dashboard](https://developers.cloudflare.com/waf/rate-limiting-rules/create-zone-dashboard/)).
- [ ] In the Cloudflare dashboard, open the openorbia.com zone and go to the **Security rules** page.
- [ ] Select **Create rule** > **Rate limiting rules**.
- [ ] Rule name: `MCP flood guard`.
- [ ] Field **URI Path**, operator **equals**, value `/mcp`.
- [ ] With the same characteristics: **IP** (the only choice on Free).
- [ ] When rate exceeds: **30** requests per **10 seconds**. That is far above what one assistant sends, and the server's own
      limit (60 a minute) still applies below it.
- [ ] Then take action: **Block**, duration **10 seconds** (the Free plan's value).
- [ ] Select **Deploy**.
- [ ] Check: after it is deployed, a normal lookup from Claude still works.
