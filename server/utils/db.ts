import { useDatabase } from "nitro/database";

export type AppDatabase = ReturnType<typeof useDatabase>;

const schemaReadyByDatabase = new WeakMap<object, Promise<void>>();

// The application intentionally starts from the snapshot-backed model. Existing
// data from incompatible pre-snapshot schemas is discarded, while additive
// changes to the current model use explicit migrations below.
const FINAL_SCHEMA = `
DELETE FROM schema_migrations;
DROP TABLE IF EXISTS record_revision;
DROP TABLE IF EXISTS record;
DROP TABLE IF EXISTS record_field_option;
DROP TABLE IF EXISTS record_field_definition;
DROP TABLE IF EXISTS record_type_definition;
DROP TABLE IF EXISTS dictionary_item;
DROP TABLE IF EXISTS household_config;
DROP TABLE IF EXISTS caregiver_session;
DROP TABLE IF EXISTS baby;
DROP TABLE IF EXISTS caregiver;
DROP TABLE IF EXISTS household;

CREATE TABLE household (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE caregiver (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE baby (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE caregiver_session (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id) ON DELETE CASCADE
);

CREATE TABLE household_config (
  household_id TEXT PRIMARY KEY,
  group_window_minutes INTEGER NOT NULL DEFAULT 5 CHECK (group_window_minutes > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE record_type_definition (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  type_key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'favorite',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (household_id, type_key),
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE record_field_definition (
  id TEXT PRIMARY KEY,
  record_type_id TEXT NOT NULL,
  field_key TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('number', 'text', 'dictionary')),
  required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
  unit TEXT,
  step REAL,
  default_value TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (record_type_id, field_key),
  FOREIGN KEY (record_type_id) REFERENCES record_type_definition(id) ON DELETE CASCADE
);

CREATE TABLE record_field_option (
  id TEXT PRIMARY KEY,
  record_field_id TEXT NOT NULL,
  option_key TEXT NOT NULL,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (record_field_id, option_key),
  FOREIGN KEY (record_field_id) REFERENCES record_field_definition(id) ON DELETE CASCADE
);

CREATE TABLE record (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  baby_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  type_key TEXT NOT NULL,
  record_time TEXT NOT NULL,
  remark TEXT,
  field_values_json TEXT NOT NULL,
  record_type_snapshot_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE,
  FOREIGN KEY (baby_id) REFERENCES baby(id) ON DELETE RESTRICT,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id) ON DELETE RESTRICT,
  FOREIGN KEY (updated_by) REFERENCES caregiver(id) ON DELETE RESTRICT
);

CREATE TABLE record_revision (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  record_time TEXT NOT NULL,
  remark TEXT,
  field_values_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  UNIQUE (record_id, version),
  FOREIGN KEY (record_id) REFERENCES record(id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by) REFERENCES caregiver(id) ON DELETE RESTRICT
);

CREATE INDEX idx_caregiver_household ON caregiver(household_id);
CREATE INDEX idx_baby_household ON baby(household_id);
CREATE INDEX idx_caregiver_session_household ON caregiver_session(household_id);
CREATE INDEX idx_caregiver_session_caregiver ON caregiver_session(caregiver_id);
CREATE INDEX idx_record_type_household_order
  ON record_type_definition(household_id, sort_order, name);
CREATE INDEX idx_record_field_type_order
  ON record_field_definition(record_type_id, sort_order, name);
CREATE INDEX idx_record_field_option_order
  ON record_field_option(record_field_id, sort_order, label);
CREATE INDEX idx_record_baby_record_time ON record(baby_id, record_time DESC);
CREATE INDEX idx_record_household_record_time ON record(household_id, record_time DESC);
CREATE INDEX idx_revision_record_version ON record_revision(record_id, version DESC);
`;

const SNAPSHOT_SCHEMA_VERSION = "0009-final-snapshot-reset";
const CURRENT_SCHEMA_VERSION = "0010-record-updater";
// SQLite cannot add a NOT NULL REFERENCES column in place. Backfill every row
// before publishing the new version; all current writes supply a validated ID.
const ADD_RECORD_UPDATER = `
ALTER TABLE record
  ADD COLUMN updated_by TEXT REFERENCES caregiver(id) ON DELETE RESTRICT;
UPDATE record SET updated_by = caregiver_id WHERE updated_by IS NULL;
`;

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

async function initSchema(db: AppDatabase): Promise<void> {
  await db.exec("PRAGMA foreign_keys = ON");
  await db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const current = rowsOf<{ version: string }>(
    await db.sql`SELECT version FROM schema_migrations WHERE version = ${CURRENT_SCHEMA_VERSION} LIMIT 1`,
  );
  if (current.length > 0) return;
  const snapshot = rowsOf<{ version: string }>(
    await db.sql`SELECT version FROM schema_migrations WHERE version = ${SNAPSHOT_SCHEMA_VERSION} LIMIT 1`,
  );
  await db.exec("BEGIN");
  try {
    if (snapshot.length > 0) {
      const columns = rowsOf<{ name: string }>(await db.sql`PRAGMA table_info(record)`);
      if (!columns.some((column) => column.name === "updated_by")) {
        await db.exec(ADD_RECORD_UPDATER);
      } else {
        await db.exec("UPDATE record SET updated_by = caregiver_id WHERE updated_by IS NULL");
      }
    } else {
      await db.exec(FINAL_SCHEMA);
    }
    await db.sql`
      INSERT INTO schema_migrations (version, applied_at)
      VALUES (${CURRENT_SCHEMA_VERSION}, ${new Date().toISOString()})
    `;
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export async function ensureSchema(): Promise<void> {
  const db = useDatabase();
  const key = db as unknown as object;
  let ready = schemaReadyByDatabase.get(key);
  if (!ready) {
    ready = initSchema(db).catch((error) => {
      schemaReadyByDatabase.delete(key);
      throw error;
    });
    schemaReadyByDatabase.set(key, ready);
  }
  await ready;
}

export function getDb(): AppDatabase {
  return useDatabase();
}

export async function getSchemaVersion(): Promise<string | null> {
  await ensureSchema();
  const result = rowsOf<{ version: string }>(
    await getDb().sql`SELECT version FROM schema_migrations ORDER BY applied_at DESC LIMIT 1`,
  );
  return result[0]?.version ?? null;
}

export async function withTransaction<T>(action: (db: AppDatabase) => Promise<T>): Promise<T> {
  const db = getDb();
  await db.exec("BEGIN");
  try {
    const result = await action(db);
    await db.exec("COMMIT");
    return result;
  } catch (error) {
    await db.exec("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
