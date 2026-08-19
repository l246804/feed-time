import { useDatabase } from "nitro/database";

let schemaReady: Promise<void> | null = null;

const SCHEMA_SQL = `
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
  device_key TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id)
);
CREATE TABLE IF NOT EXISTS baby (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (household_id) REFERENCES household(id)
);
CREATE TABLE IF NOT EXISTS record (
  id TEXT PRIMARY KEY,
  baby_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  data_json TEXT NOT NULL,
  status TEXT NOT NULL,
  version INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (baby_id) REFERENCES baby(id),
  FOREIGN KEY (caregiver_id) REFERENCES caregiver(id)
);
CREATE TABLE IF NOT EXISTS record_version (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  FOREIGN KEY (record_id) REFERENCES record(id)
);
CREATE TABLE IF NOT EXISTS household_setting (
  household_id TEXT PRIMARY KEY,
  milk_default_ml INTEGER NOT NULL DEFAULT 10,
  water_default_ml INTEGER NOT NULL DEFAULT 10,
  quick_notes TEXT NOT NULL DEFAULT '[]',
  FOREIGN KEY (household_id) REFERENCES household(id)
);
CREATE TABLE IF NOT EXISTS dictionary_seed (
  household_id TEXT PRIMARY KEY,
  seeded INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (household_id) REFERENCES household(id)
);
CREATE TABLE IF NOT EXISTS dictionary (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (household_id) REFERENCES household(id),
  UNIQUE (household_id, kind, label)
);
`;

async function initSchema() {
  const db = useDatabase();
  await db.exec(SCHEMA_SQL);
  await migrateSchema(db);
}

/** 轻量迁移：早期开发库可能缺列，幂等地补齐。 */
async function migrateSchema(db: ReturnType<typeof useDatabase>): Promise<void> {
  const caregiverColumns = (await db.prepare("PRAGMA table_info(caregiver)").all()) as unknown as {
    name: string;
  }[];
  const caregiverNames = caregiverColumns.map((row) => String(row.name));
  if (!caregiverNames.includes("device_key")) {
    await db.exec("ALTER TABLE caregiver ADD COLUMN device_key TEXT");
  }

  // 迁移：早期版本的字典播种状态存在 household_setting.dictionary_seeded，
  // 复制到 dictionary_seed（旧库才有此列，新库直接跳过）。
  const settingColumns = (await db
    .prepare("PRAGMA table_info(household_setting)")
    .all()) as unknown as {
    name: string;
  }[];
  const settingNames = settingColumns.map((row) => String(row.name));
  if (settingNames.includes("dictionary_seeded")) {
    await db.exec(`
      INSERT OR IGNORE INTO dictionary_seed (household_id, seeded)
      SELECT household_id, dictionary_seeded FROM household_setting
    `);
  }
}

/** 确保表结构已就绪（幂等、进程内只执行一次）。 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = initSchema().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

export function getDb() {
  return useDatabase();
}
