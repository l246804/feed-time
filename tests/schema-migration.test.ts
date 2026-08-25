import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let babyId = "";
let caregiverId = "";
let sessionToken = "";
let recordId = "";

function removeUpdatedByColumn(databasePath: string): void {
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    CREATE TABLE record_legacy (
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
    )
  `);
  db.exec(`
    INSERT INTO record_legacy (
      id, household_id, baby_id, caregiver_id, type_key, record_time, remark,
      field_values_json, record_type_snapshot_json, status, current_version,
      created_at, updated_at
    )
    SELECT id, household_id, baby_id, caregiver_id, type_key, record_time, remark,
      field_values_json, record_type_snapshot_json, status, current_version,
      created_at, updated_at
    FROM record
  `);
  db.exec("DROP TABLE record_revision");
  db.exec("DROP TABLE record");
  db.exec("ALTER TABLE record_legacy RENAME TO record");
  db.exec(`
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
    )
  `);
  db.exec("CREATE INDEX idx_record_baby_record_time ON record(baby_id, record_time DESC)");
  db.exec(
    "CREATE INDEX idx_record_household_record_time ON record(household_id, record_time DESC)",
  );
  db.exec("CREATE INDEX idx_revision_record_version ON record_revision(record_id, version DESC)");
  db.exec("DELETE FROM schema_migrations");
  db.exec(`
    INSERT INTO schema_migrations (version, applied_at)
    VALUES ('0009-final-snapshot-reset', '2026-08-24T00:00:00.000Z')
  `);
  db.exec("PRAGMA foreign_keys = ON");
  db.close();
}

beforeAll(async () => {
  ensureBuild();
  const tempDir = makeTempDir();
  const bootstrapServer = await spawnProdServer(tempDir);
  try {
    const household = await postJson(bootstrapServer.base, "/api/households", {
      name: "迁移复现家庭",
      nickname: "妈妈",
    });
    householdId = household.data.household.id;
    caregiverId = household.data.caregiver.id;
    sessionToken = household.data.sessionToken;
    const baby = await postJson(bootstrapServer.base, "/api/babies", {
      householdId,
      name: "宝宝",
    });
    babyId = baby.data.baby.id;
    const type = await postJson(bootstrapServer.base, "/api/record-types", {
      householdId,
      name: "迁移测试",
      fields: [],
    });
    const record = await postJson(bootstrapServer.base, "/api/records", {
      householdId,
      babyId,
      type: type.data.recordType.typeKey,
      recordTime: "2026-08-25T08:00:00.000Z",
      fieldValues: {},
    });
    recordId = record.data.record.id;
  } finally {
    await stopServer(bootstrapServer.server);
  }

  removeUpdatedByColumn(join(tempDir, ".data", "feed-time.sqlite"));
  testServer = await spawnProdServer(tempDir);
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("记录元数据 schema migration", () => {
  it("升级已标记的旧数据库并保留记录", async () => {
    const response = await fetch(
      `${testServer.base}/api/records?householdId=${householdId}&babyId=${babyId}`,
      { headers: { authorization: `Bearer ${sessionToken}` } },
    );
    const data = (await response.json()) as { records: Array<Record<string, unknown>> };

    expect(response.status).toBe(200);
    expect(data.records).toContainEqual(
      expect.objectContaining({ id: recordId, caregiverId, updatedBy: caregiverId }),
    );
  });
});
