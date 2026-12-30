CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('maker','reader')),
  tool_url TEXT,
  country TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_waitlist_created ON waitlist(created_at);

-- Launch Week: one row per launched tool. Edit data/launches.json and run `npm run seed:local` / `npm run seed:remote`.
CREATE TABLE IF NOT EXISTS launches (
  slug         TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  tagline      TEXT NOT NULL,
  description  TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('biz','job','sec','dev')),   -- dev: a live database needs the migration in lib/migrations.js
  repo_url     TEXT,
  website_url  TEXT,
  logo_url     TEXT,
  screenshots  TEXT NOT NULL DEFAULT '[]',   -- JSON: [{ "src": "/launches/<slug>/shot-1.png", "alt": "..." }]
  video_url    TEXT,
  maker_name   TEXT NOT NULL,
  maker_links  TEXT NOT NULL DEFAULT '[]',   -- JSON: [{ "label": "GitHub", "url": "https://..." }]
  maker_story  TEXT NOT NULL DEFAULT '',
  license      TEXT NOT NULL,
  launch_week  INTEGER NOT NULL,
  launch_date  TEXT NOT NULL,                -- YYYY-MM-DD; voting opens 12:00 AM Central that day (lib/voting-window.js)
  facts        TEXT NOT NULL DEFAULT '{}'    -- JSON "Free facts": freeTier, cardRequired, dataLocation, setup, catch, lastChecked, testedBy
);
CREATE INDEX IF NOT EXISTS idx_launches_week ON launches(launch_week);

-- One upvote per launch and visitor for the whole launch week. voter_hash is an HMAC of IP + user agent, salted with the
-- launch week and a server secret: the IP and user agent themselves are never stored, and there are no cookies.
CREATE TABLE IF NOT EXISTS votes (
  launch_slug TEXT NOT NULL REFERENCES launches(slug) ON DELETE CASCADE,
  voter_hash  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (launch_slug, voter_hash)
);

-- Fixed-window rate limiter for POST /api/vote. The key is another HMAC (no raw IP); rows expire after their window.
CREATE TABLE IF NOT EXISTS rate_limits (
  key        TEXT PRIMARY KEY,
  count      INTEGER NOT NULL,
  expires_at INTEGER NOT NULL                -- unix seconds
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);

-- How many times each tool's link was followed through /go/<slug>, per day (Pacific). Only a count: no IP address, user agent,
-- referrer or cookie is stored, and nothing in the table can be tied to a visitor.
-- Lookups through the MCP server (lib/mcp.js): one row per MCP tool per Pacific day with a count; nothing about who asked
CREATE TABLE IF NOT EXISTS mcp_calls (
  tool  TEXT NOT NULL,                       -- search_free_tools, get_tool, free_alternatives or this_weeks_launches
  day   TEXT NOT NULL,                       -- YYYY-MM-DD, Pacific
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tool, day)
);

CREATE TABLE IF NOT EXISTS clicks (
  slug  TEXT NOT NULL,                       -- a tool on the Launch List (public/assets/tools.js)
  day   TEXT NOT NULL,                       -- YYYY-MM-DD, Pacific
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, day)
);

-- Tools submitted through /submit/ (POST /api/submit). status starts as 'new'; the founder reviews them by hand. Only what the maker typed is
-- stored: no IP address, user agent or referrer. The maker's email is used to send a confirmation and to reply, nothing else.
CREATE TABLE IF NOT EXISTS submissions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_name     TEXT NOT NULL,
  url           TEXT NOT NULL,               -- repo or site, https
  maker_name    TEXT NOT NULL,
  email         TEXT NOT NULL,
  category      TEXT NOT NULL,               -- biz | job | sec | other, or '' (optional since the paste-a-link form)
  license       TEXT NOT NULL,
  free_tier     TEXT NOT NULL,               -- what is free
  card_required TEXT NOT NULL,               -- yes | no | unknown
  setup         TEXT NOT NULL,               -- browser | desktop | selfhost | other, or ''
  paid_level    TEXT NOT NULL,               -- none | optional | required
  paid_deps     TEXT NOT NULL DEFAULT '',
  assets_link   TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'new',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  free_kind     TEXT NOT NULL DEFAULT '',    -- open_source | free_plan ('' on rows from before the paste-a-link form)
  description   TEXT NOT NULL DEFAULT '',    -- one line, as the maker left it (often filled in from their page; not checked)
  image_url     TEXT NOT NULL DEFAULT '',    -- https link to a logo or image the maker kept (from their page; not checked)
  week_date     TEXT NOT NULL DEFAULT '',    -- the Launch Week the maker picked (its Monday), or '' (lib/slots.js)
  status_token  TEXT NOT NULL DEFAULT '',    -- random; the private status link /submit/status/?t=... (lib/submit-status.js)
  badge_url     TEXT NOT NULL DEFAULT '',    -- https page where the maker added the OpenOrbia badge, or '' (reviewed first)
  review_note   TEXT NOT NULL DEFAULT '',    -- the founder's note to the maker, shown on the status page
  maker_story   TEXT NOT NULL DEFAULT '',    -- why the maker built it (optional), opens the Discussion on the launch page
  updates_ok    INTEGER NOT NULL DEFAULT 0,  -- 1: the maker asked for launch emails (live, final results); off from their status page
  updates_sent  TEXT NOT NULL DEFAULT ''     -- the launch emails already sent, comma-separated: live, results (lib/maker-updates.js)
);
CREATE INDEX IF NOT EXISTS idx_submissions_token ON submissions(status_token);

-- "Find me a free tool" questions from /request/ (POST /api/request). email is optional; publish_ok is 1 only when the visitor agreed that the
-- question may be published (without the email).
CREATE TABLE IF NOT EXISTS requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  task         TEXT NOT NULL,
  audience     TEXT NOT NULL,                -- biz | job | sec | other
  no_install   INTEGER NOT NULL DEFAULT 0,
  no_card      INTEGER NOT NULL DEFAULT 0,
  runs_locally INTEGER NOT NULL DEFAULT 0,
  email        TEXT NOT NULL DEFAULT '',
  publish_ok   INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'new',
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- "Did this work for you?" on tool pages (POST /api/feedback, lib/feedback.js). One answer per visitor per tool: visitor_hash is an HMAC
-- of the network address and browser with the server secret and the tool's slug, so neither is stored and answering again changes the
-- answer instead of adding one. A note is shown on the tool page only after an admin sets status to 'approved' at /admin/#feedback.
CREATE TABLE IF NOT EXISTS tool_feedback (
  slug          TEXT NOT NULL,
  visitor_hash  TEXT NOT NULL,
  outcome       TEXT NOT NULL CHECK (outcome IN ('worked','stuck')),
  note          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','approved','hidden')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (slug, visitor_hash)
);

-- Searches on /tools/ with no exact match (lib/search-misses.js): the words (lowercased, never personal details), the day and a count.
-- Nothing about the person. Rows older than 90 days are deleted. Listed at /admin/#searches.
CREATE TABLE IF NOT EXISTS search_misses (
  term   TEXT NOT NULL,
  day    TEXT NOT NULL,
  kind   TEXT NOT NULL CHECK (kind IN ('none','close')),
  count  INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (term, day)
);

-- Where launch visitors come from and which sites show the live badge (lib/share-tracking.js): the launch, the day, the kind, the
-- source (a place such as x or linkedin, or a website's hostname) and a count. Nothing about the person. Rows go after 90 days.
-- Listed at /admin/#shares.
CREATE TABLE IF NOT EXISTS share_counts (
  slug    TEXT NOT NULL,
  day     TEXT NOT NULL,
  kind    TEXT NOT NULL CHECK (kind IN ('visit','badge')),
  source  TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (slug, day, kind, source)
);

-- Admin vote adjustments (/admin/, lib/admin-api.js). Kept apart from votes on purpose: visitor votes are never inserted, changed or
-- deleted by an admin, and the public pages keep counting the votes table only. Every row says who made it, when and why. A mistake is
-- undone by marking the row reverted (with its own reason), never by deleting it. No foreign key, so the record outlives a launch.
CREATE TABLE IF NOT EXISTS vote_adjustments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  launch_slug   TEXT NOT NULL,
  delta         INTEGER NOT NULL CHECK (delta <> 0 AND delta BETWEEN -1000 AND 1000),
  reason        TEXT NOT NULL CHECK (length(trim(reason)) >= 10),
  admin_email   TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  reverted_at   TEXT,
  reverted_by   TEXT,
  revert_reason TEXT,
  batch_id      TEXT                      -- shared by the rows of one bulk adjustment
);
CREATE INDEX IF NOT EXISTS idx_vote_adjustments_slug ON vote_adjustments(launch_slug);

-- Everything an admin changes, append-only: adjustments made and reverted. details is JSON.
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_email TEXT NOT NULL,
  action      TEXT NOT NULL,
  target      TEXT NOT NULL DEFAULT '',
  details     TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at);

-- Launchpad Boost (lib/boost.js): a paid or anniversary 7-day spotlight on the homepage, labeled Promoted. tool_slug is a tool on the
-- Launch List (public/assets/tools.js); tools are not a database table. No email, IP address or card detail is stored.
CREATE TABLE IF NOT EXISTS boosts (id INTEGER PRIMARY KEY AUTOINCREMENT, tool_slug TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('paid','free')), is_featured INTEGER NOT NULL DEFAULT 0, featured_until TEXT, stripe_session_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE UNIQUE INDEX IF NOT EXISTS idx_boosts_one_free ON boosts(tool_slug) WHERE kind = 'free';
CREATE UNIQUE INDEX IF NOT EXISTS idx_boosts_session ON boosts(stripe_session_id);

-- Makers who claimed their tool listing by linking to its OpenOrbia page from the tool's own site or README (lib/claim.js). The
-- email is for us only and never shown; note is what they asked us to change. The tool page shows "Verified maker" while a claim
-- is verified; the founder can revoke one in Admin > Claims.
CREATE TABLE IF NOT EXISTS claims (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL,
  email       TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  source_url  TEXT NOT NULL DEFAULT '',     -- where the link was found: the website, or the GitHub README
  status      TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'revoked')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_claims_slug ON claims(slug, status);

-- Questions sent from the "Need help?" bubble on maker pages (lib/help-bubble.js). Each is also emailed to the contact inbox, with
-- Reply going to the maker; the founder marks it answered in Admin > Help messages. The email is only used to reply.
CREATE TABLE IF NOT EXISTS help_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  page        TEXT NOT NULL DEFAULT '',     -- the maker page it was sent from, e.g. /submit/
  email       TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'answered')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Site switches from the admin dashboard (lib/site-settings.js): one JSON value per key (announcement, switches, hidden)
CREATE TABLE IF NOT EXISTS site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Price-change alerts (lib/tool-alerts.js): one row per address and tool. 'pending' until the address confirms (double opt-in);
-- last_event is the date of the newest change already emailed. Stopping an alert deletes its row.
CREATE TABLE IF NOT EXISTS tool_alerts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  email        TEXT NOT NULL,
  slug         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
  last_event   TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at TEXT,
  UNIQUE (email, slug)
);
