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
`;

async function initSchema() {
  const db = useDatabase();
  await db.exec(SCHEMA_SQL);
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
