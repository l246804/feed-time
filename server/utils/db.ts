import { useDatabase } from "nitro/database";

export type AppDatabase = ReturnType<typeof useDatabase>;

const schemaReadyByDatabase = new WeakMap<object, Promise<void>>();

const CANONICAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS household (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS caregiver (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS baby (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS household_config (
  household_id TEXT PRIMARY KEY,
  ml_step INTEGER CHECK (ml_step > 0),
  group_window_minutes INTEGER NOT NULL DEFAULT 5 CHECK (group_window_minutes > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dictionary_item (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (household_id, kind, item_key),
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS record (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  baby_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE,
  FOREIGN KEY (baby_id) REFERENCES baby(id) ON DELETE RESTRICT,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS record_revision (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  data_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  UNIQUE (record_id, version),
  FOREIGN KEY (record_id) REFERENCES record(id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by) REFERENCES caregiver(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_caregiver_household ON caregiver(household_id);
CREATE INDEX IF NOT EXISTS idx_baby_household ON baby(household_id);
CREATE INDEX IF NOT EXISTS idx_dictionary_household_kind ON dictionary_item(household_id, kind, sort_order);
CREATE INDEX IF NOT EXISTS idx_record_baby_occurred ON record(baby_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_record_household_occurred ON record(household_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_revision_record_version ON record_revision(record_id, version DESC);
`;

const SESSION_MIGRATION = `
CREATE TABLE IF NOT EXISTS caregiver_session (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_caregiver_session_household ON caregiver_session(household_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_session_caregiver ON caregiver_session(caregiver_id);
`;

const RECORD_DEFAULTS_MIGRATION = `
ALTER TABLE household_config ADD COLUMN milk_default_ml INTEGER CHECK (milk_default_ml >= 0);
ALTER TABLE household_config ADD COLUMN water_default_ml INTEGER CHECK (water_default_ml >= 0);
`;

const OPTIONAL_FEEDING_DEFAULTS_MIGRATION = `
CREATE TABLE household_config_next (
  household_id TEXT PRIMARY KEY,
  ml_step INTEGER CHECK (ml_step > 0),
  milk_default_ml INTEGER CHECK (milk_default_ml >= 0),
  water_default_ml INTEGER CHECK (water_default_ml >= 0),
  group_window_minutes INTEGER NOT NULL DEFAULT 5 CHECK (group_window_minutes > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

INSERT INTO household_config_next
  (household_id, ml_step, milk_default_ml, water_default_ml,
   group_window_minutes, created_at, updated_at)
SELECT household_id, ml_step, milk_default_ml, water_default_ml,
       group_window_minutes, created_at, updated_at
FROM household_config;

DROP TABLE household_config;
ALTER TABLE household_config_next RENAME TO household_config;
`;

const DYNAMIC_RECORD_TYPES_MIGRATION = `
CREATE TABLE IF NOT EXISTS record_type_definition (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  type_key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'notebook-pen',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (household_id, type_key),
  FOREIGN KEY (household_id) REFERENCES household(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS record_field_definition (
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

CREATE TABLE IF NOT EXISTS record_field_option (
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

CREATE INDEX IF NOT EXISTS idx_record_type_household_order
  ON record_type_definition(household_id, sort_order, name);
CREATE INDEX IF NOT EXISTS idx_record_field_type_order
  ON record_field_definition(record_type_id, sort_order, name);
CREATE INDEX IF NOT EXISTS idx_record_field_option_order
  ON record_field_option(record_field_id, sort_order, label);
`;

const LEGACY_DICTIONARY_IMPORT_MIGRATION = `
ALTER TABLE record_type_definition
  ADD COLUMN legacy_dictionary_synced INTEGER NOT NULL DEFAULT 0
  CHECK (legacy_dictionary_synced IN (0, 1));
`;

// Record data is intentionally reset here. The product no longer migrates the old
// occurred_at/data/revision shape: every new record owns its type definition snapshot.
const RECORD_TYPE_SNAPSHOT_MIGRATION = `
DROP TABLE IF EXISTS record_revision;
DROP TABLE IF EXISTS record;

CREATE TABLE record (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  baby_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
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
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id) ON DELETE RESTRICT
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

CREATE INDEX IF NOT EXISTS idx_record_baby_record_time ON record(baby_id, record_time DESC);
CREATE INDEX IF NOT EXISTS idx_record_household_record_time ON record(household_id, record_time DESC);
CREATE INDEX IF NOT EXISTS idx_revision_record_version ON record_revision(record_id, version DESC);
`;

const MIGRATIONS = [
  { version: "0001-canonical-schema", sql: CANONICAL_SCHEMA },
  { version: "0002-caregiver-sessions", sql: SESSION_MIGRATION },
  { version: "0003-record-defaults", sql: RECORD_DEFAULTS_MIGRATION },
  { version: "0004-dynamic-record-types", sql: DYNAMIC_RECORD_TYPES_MIGRATION },
  { version: "0005-legacy-dictionary-import", sql: LEGACY_DICTIONARY_IMPORT_MIGRATION },
  { version: "0006-optional-feeding-defaults", sql: OPTIONAL_FEEDING_DEFAULTS_MIGRATION },
  { version: "0007-record-type-snapshot", sql: RECORD_TYPE_SNAPSHOT_MIGRATION },
];

async function initSchema(db: AppDatabase): Promise<void> {
  await db.exec("PRAGMA foreign_keys = ON");
  await db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );

  for (const migration of MIGRATIONS) {
    const result = (await db.sql<{ rows?: { version: string }[] }>`
      SELECT version FROM schema_migrations WHERE version = ${migration.version} LIMIT 1
    `) as { rows?: { version: string }[] };
    if ((result.rows ?? []).length > 0) continue;

    await db.exec("BEGIN");
    try {
      await db.exec(migration.sql);
      await db.sql`
        INSERT INTO schema_migrations (version, applied_at)
        VALUES (${migration.version}, ${new Date().toISOString()})
      `;
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK").catch(() => undefined);
      throw error;
    }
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
  const result = (await getDb().sql<{ rows?: { version: string }[] }>`
    SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1
  `) as { rows?: { version: string }[] };
  return result.rows?.[0]?.version ?? null;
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
