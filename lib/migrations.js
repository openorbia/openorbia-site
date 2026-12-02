// Changes to a database that already exists. schema.sql only creates what is missing (CREATE TABLE IF NOT EXISTS), so a new
// column on an existing table needs an ALTER. Each migration says how to tell whether it is already applied, so running
// `npm run db:migrate:local` / `db:migrate:remote` again is safe.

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
    sql: "CREATE TABLE submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, tool_name TEXT NOT NULL, url TEXT NOT NULL, maker_name TEXT NOT NULL, email TEXT NOT NULL, category TEXT NOT NULL, license TEXT NOT NULL, free_tier TEXT NOT NULL, card_required TEXT NOT NULL, setup TEXT NOT NULL, paid_level TEXT NOT NULL, paid_deps TEXT NOT NULL DEFAULT '', assets_link TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL DEFAULT (datetime('now')), free_kind TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '')",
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
];
