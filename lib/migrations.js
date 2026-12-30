// Changes to a database that already exists. schema.sql only creates what is missing (CREATE TABLE IF NOT EXISTS), so a new
// column on an existing table needs an ALTER. Each migration says how to tell whether it is already applied, so running
// `npm run db:migrate:local` / `db:migrate:remote` again is safe.

// every column of launches, in schema.sql order (the rebuild below copies them by name)
const LAUNCH_COLUMNS = 'slug, name, tagline, description, category, repo_url, website_url, logo_url, screenshots, video_url, maker_name, maker_links, maker_story, license, launch_week, launch_date, facts';

export const MIGRATIONS = [
  {
    name: 'launches.facts (Free facts)',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('launches') WHERE name = 'facts'",
    sql: "ALTER TABLE launches ADD COLUMN facts TEXT NOT NULL DEFAULT '{}'",
  },
  {
    name: 'clicks (per-tool click counts)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'clicks'",
    sql: 'CREATE TABLE clicks (slug TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (slug, day))',
  },
  {
    name: 'submissions (tools submitted at /submit/)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'submissions'",
    sql: "CREATE TABLE submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, tool_name TEXT NOT NULL, url TEXT NOT NULL, maker_name TEXT NOT NULL, email TEXT NOT NULL, category TEXT NOT NULL, license TEXT NOT NULL, free_tier TEXT NOT NULL, card_required TEXT NOT NULL, setup TEXT NOT NULL, paid_level TEXT NOT NULL, paid_deps TEXT NOT NULL DEFAULT '', assets_link TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL DEFAULT (datetime('now')), free_kind TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '', week_date TEXT NOT NULL DEFAULT '', status_token TEXT NOT NULL DEFAULT '', badge_url TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '', maker_story TEXT NOT NULL DEFAULT '', updates_ok INTEGER NOT NULL DEFAULT 0, updates_sent TEXT NOT NULL DEFAULT '')",
  },
  {
    name: 'requests (Find me a free tool, at /request/)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'requests'",
    sql: "CREATE TABLE requests (id INTEGER PRIMARY KEY AUTOINCREMENT, task TEXT NOT NULL, audience TEXT NOT NULL, no_install INTEGER NOT NULL DEFAULT 0, no_card INTEGER NOT NULL DEFAULT 0, runs_locally INTEGER NOT NULL DEFAULT 0, email TEXT NOT NULL DEFAULT '', publish_ok INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: 'mcp_calls (lookups by AI assistants through /mcp, per tool per day)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'mcp_calls'",
    sql: 'CREATE TABLE mcp_calls (tool TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (tool, day))',
  },
  {
    name: 'vote_adjustments (admin adjustments, kept apart from visitor votes)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'vote_adjustments'",
    sql: "CREATE TABLE vote_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, launch_slug TEXT NOT NULL, delta INTEGER NOT NULL CHECK (delta <> 0 AND delta BETWEEN -1000 AND 1000), reason TEXT NOT NULL CHECK (length(trim(reason)) >= 10), admin_email TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), reverted_at TEXT, reverted_by TEXT, revert_reason TEXT, batch_id TEXT)",
  },
  {
    name: 'vote_adjustments.batch_id (rows of one bulk adjustment)',
    // counts as applied when the table is not there yet: the CREATE TABLE above already includes the column
    applied: "SELECT (NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vote_adjustments') OR EXISTS (SELECT 1 FROM pragma_table_info('vote_adjustments') WHERE name = 'batch_id')) AS n",
    sql: 'ALTER TABLE vote_adjustments ADD COLUMN batch_id TEXT',
  },
  {
    name: 'idx_vote_adjustments_slug',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_vote_adjustments_slug'",
    sql: 'CREATE INDEX idx_vote_adjustments_slug ON vote_adjustments(launch_slug)',
  },
  {
    name: 'admin_audit_log (what admins changed, append-only)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'admin_audit_log'",
    sql: "CREATE TABLE admin_audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, admin_email TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: 'idx_admin_audit_created',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_admin_audit_created'",
    sql: 'CREATE INDEX idx_admin_audit_created ON admin_audit_log(created_at)',
  },
  {
    name: 'submissions.free_kind (open source or a real free plan, from the paste-a-link form)',
    // counts as applied when the table is not there yet: the CREATE TABLE above already includes the column
    applied: "SELECT (NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submissions') OR EXISTS (SELECT 1 FROM pragma_table_info('submissions') WHERE name = 'free_kind')) AS n",
    sql: "ALTER TABLE submissions ADD COLUMN free_kind TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.description (one line, from the paste-a-link form)',
    // counts as applied when the table is not there yet: the CREATE TABLE above already includes the column
    applied: "SELECT (NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submissions') OR EXISTS (SELECT 1 FROM pragma_table_info('submissions') WHERE name = 'description')) AS n",
    sql: "ALTER TABLE submissions ADD COLUMN description TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.image_url (logo or image link, from the paste-a-link form)',
    // counts as applied when the table is not there yet: the CREATE TABLE above already includes the column
    applied: "SELECT (NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submissions') OR EXISTS (SELECT 1 FROM pragma_table_info('submissions') WHERE name = 'image_url')) AS n",
    sql: "ALTER TABLE submissions ADD COLUMN image_url TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'tool_feedback ("Did this work for you?" on tool pages)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'tool_feedback'",
    sql: "CREATE TABLE tool_feedback (slug TEXT NOT NULL, visitor_hash TEXT NOT NULL, outcome TEXT NOT NULL CHECK (outcome IN ('worked','stuck')), note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','approved','hidden')), created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (slug, visitor_hash))",
  },
  {
    name: "boosts (Launchpad Boost)",
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'boosts'",
    sql: "CREATE TABLE boosts (id INTEGER PRIMARY KEY AUTOINCREMENT, tool_slug TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('paid','free')), is_featured INTEGER NOT NULL DEFAULT 0, featured_until TEXT, stripe_session_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: "idx_boosts_one_free",
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_boosts_one_free'",
    sql: "CREATE UNIQUE INDEX idx_boosts_one_free ON boosts(tool_slug) WHERE kind = 'free'",
  },
  {
    name: "idx_boosts_session",
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_boosts_session'",
    sql: "CREATE UNIQUE INDEX idx_boosts_session ON boosts(stripe_session_id)",
  },
  {
    name: 'submissions.week_date (the Launch Week the maker picked, a Monday (lib/slots.js))',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'week_date'",
    sql: "ALTER TABLE submissions ADD COLUMN week_date TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.status_token (the private status link (lib/submit-status.js))',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'status_token'",
    sql: "ALTER TABLE submissions ADD COLUMN status_token TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.badge_url (where the maker added the OpenOrbia badge (reviewed first))',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'badge_url'",
    sql: "ALTER TABLE submissions ADD COLUMN badge_url TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.review_note (the founder note shown on the status page)',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'review_note'",
    sql: "ALTER TABLE submissions ADD COLUMN review_note TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'submissions.maker_story (why the maker built it, opens the Discussion on the launch page)',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'maker_story'",
    sql: "ALTER TABLE submissions ADD COLUMN maker_story TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'idx_submissions_token',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_submissions_token'",
    sql: "CREATE INDEX idx_submissions_token ON submissions(status_token)",
  },
  {
    name: 'claims (makers who verified their tool listing, lib/claim.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'claims'",
    sql: "CREATE TABLE claims (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, email TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'revoked')), created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: 'idx_claims_slug',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_claims_slug'",
    sql: "CREATE INDEX idx_claims_slug ON claims(slug, status)",
  },
  {
    name: 'help_messages (the "Need help?" bubble on maker pages, lib/help-bubble.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'help_messages'",
    sql: "CREATE TABLE help_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL DEFAULT '', email TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'answered')), created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: 'search_misses (searches on /tools/ with no exact match, lib/search-misses.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'search_misses'",
    sql: "CREATE TABLE search_misses (term TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('none','close')), count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (term, day))",
  },
  {
    name: 'share_counts (where launch visitors come from and which sites show the live badge, lib/share-tracking.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'share_counts'",
    sql: "CREATE TABLE share_counts (slug TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('visit','badge')), source TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (slug, day, kind, source))",
  },
  {
    name: 'site_settings (announcement bar, form switches and hidden launches, set from the admin dashboard; lib/site-settings.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'site_settings'",
    sql: "CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  },
  {
    name: 'submissions.updates_ok (the maker asked for launch emails: live and final results, lib/maker-updates.js)',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'updates_ok'",
    sql: "ALTER TABLE submissions ADD COLUMN updates_ok INTEGER NOT NULL DEFAULT 0",
  },
  {
    name: 'submissions.updates_sent (which launch emails a maker already got)',
    applied: "SELECT COUNT(*) AS n FROM pragma_table_info('submissions') WHERE name = 'updates_sent'",
    sql: "ALTER TABLE submissions ADD COLUMN updates_sent TEXT NOT NULL DEFAULT ''",
  },
  {
    name: 'tool_alerts (price-change alerts per tool, double opt-in; lib/tool-alerts.js)',
    applied: "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'tool_alerts'",
    sql: "CREATE TABLE tool_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')), last_event TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), confirmed_at TEXT, UNIQUE (email, slug))",
  },
  {
    // RUN ONLY BETWEEN LAUNCH WEEKS, when no voting is open: it rebuilds launches and votes. SQLite cannot change a CHECK, so the
    // table is copied into one with the new CHECK. votes is rebuilt too, because dropping launches would delete every vote through
    // votes' ON DELETE CASCADE (D1 enforces foreign keys, and deferring them does not stop a cascade). Order: copy both tables
    // first, drop the old votes (child) before the old launches (parent), then rename; votes_new's foreign key follows the rename
    // of launches_new to launches. Nothing is dropped before both copies exist.
    name: "launches.category allows dev (Developers), rebuilds launches and votes",
    // counts as applied when there is no launches table yet (schema.sql creates it with dev) or its CHECK already lists 'dev'
    applied: "SELECT (NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'launches') OR EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'launches' AND sql LIKE '%''dev''%')) AS n",
    sql: [
      "CREATE TABLE launches_new (slug TEXT PRIMARY KEY, name TEXT NOT NULL, tagline TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL CHECK (category IN ('biz','job','sec','dev')), repo_url TEXT, website_url TEXT, logo_url TEXT, screenshots TEXT NOT NULL DEFAULT '[]', video_url TEXT, maker_name TEXT NOT NULL, maker_links TEXT NOT NULL DEFAULT '[]', maker_story TEXT NOT NULL DEFAULT '', license TEXT NOT NULL, launch_week INTEGER NOT NULL, launch_date TEXT NOT NULL, facts TEXT NOT NULL DEFAULT '{}')",
      `INSERT INTO launches_new (${LAUNCH_COLUMNS}) SELECT ${LAUNCH_COLUMNS} FROM launches`,
      "CREATE TABLE votes_new (launch_slug TEXT NOT NULL REFERENCES launches_new(slug) ON DELETE CASCADE, voter_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (launch_slug, voter_hash))",
      'INSERT INTO votes_new (launch_slug, voter_hash, created_at) SELECT launch_slug, voter_hash, created_at FROM votes',
      'DROP TABLE votes',
      'DROP TABLE launches',
      'ALTER TABLE launches_new RENAME TO launches',
      'ALTER TABLE votes_new RENAME TO votes',
      'CREATE INDEX IF NOT EXISTS idx_launches_week ON launches(launch_week)',
    ].join('; '),
  },
];
