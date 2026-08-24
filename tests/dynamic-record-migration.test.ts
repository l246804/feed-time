import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

async function authorizedJson(
  base: string,
  path: string,
  token: string,
  init?: RequestInit,
): Promise<{ status: number; data: Record<string, any> }> {
  const headers = new Headers(init?.headers);
  headers.set("authorization", `Bearer ${token}`);
  if (init?.body) headers.set("content-type", "application/json");
  const response = await fetch(`${base}${path}`, { ...init, headers });
  return { status: response.status, data: (await response.json()) as Record<string, any> };
}

describe("动态记录类型迁移", () => {
  it("从 0002 数据库升级时原样保留旧版混合喂养并保持只读", async () => {
    ensureBuild();
    const directory = makeTempDir();
    let server: TestServer | undefined = await spawnProdServer(directory);
    try {
      const household = await postJson(server.base, "/api/households", {
        name: "迁移测试家",
        nickname: "妈妈",
      });
      const householdId = household.data.household.id as string;
      const caregiverId = household.data.caregiver.id as string;
      const token = household.data.sessionToken as string;
      const baby = await postJson(server.base, "/api/babies", { householdId, name: "宝宝" });
      const babyId = baby.data.baby.id as string;
      const customEvent = await postJson(server.base, "/api/dictionary", {
        householdId,
        kind: "special_event",
        itemKey: "vaccination",
        label: "接种",
        sortOrder: 1,
      });
      expect(customEvent.status).toBe(200);
      await stopServer(server.server);

      const database = new DatabaseSync(join(directory, ".data/feed-time.sqlite"));
      const insertDictionary = database.prepare(
        `INSERT INTO dictionary_item
          (id, household_id, kind, item_key, label, sort_order, enabled, is_default,
           created_at, updated_at)
         VALUES (?, ?, 'diaper_amount', ?, ?, ?, 1, 0, ?, ?)`,
      );
      for (const [sortOrder, [itemKey, label]] of [
        ["small", "少"],
        ["medium", "中"],
        ["large", "多"],
        ["very_large", "超多"],
      ].entries()) {
        insertDictionary.run(
          `legacy-dictionary-${sortOrder}`,
          householdId,
          itemKey,
          label,
          sortOrder,
          "2026-08-20T00:00:00.000Z",
          "2026-08-20T00:00:00.000Z",
        );
      }
      database
        .prepare(
          `UPDATE dictionary_item
           SET is_default = CASE WHEN item_key = 'large' THEN 1 ELSE 0 END
           WHERE household_id = ? AND kind = 'diaper_amount'`,
        )
        .run(householdId);
      database.exec(`
        DROP TABLE record_field_option;
        DROP TABLE record_field_definition;
        DROP TABLE record_type_definition;
        ALTER TABLE household_config DROP COLUMN milk_default_ml;
        ALTER TABLE household_config DROP COLUMN water_default_ml;
        DELETE FROM schema_migrations
        WHERE version IN (
          '0003-record-defaults',
          '0004-dynamic-record-types',
          '0005-legacy-dictionary-import',
          '0006-optional-feeding-defaults'
        );
      `);
      database
        .prepare(
          `INSERT INTO record
            (id, household_id, baby_id, caregiver_id, type, occurred_at, status, version,
             created_at, updated_at)
           VALUES (?, ?, ?, ?, 'feed', ?, 'voided', 2, ?, ?)`,
        )
        .run(
          "legacy-feed",
          householdId,
          babyId,
          caregiverId,
          "2026-08-20T08:00:00.000Z",
          "2026-08-20T08:00:00.000Z",
          "2026-08-20T08:05:00.000Z",
        );
      const insertRevision = database.prepare(
        `INSERT INTO record_revision
          (id, record_id, version, type, occurred_at, data_json, changed_by, changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      insertRevision.run(
        "legacy-revision-1",
        "legacy-feed",
        1,
        "feed",
        "2026-08-20T08:00:00.000Z",
        JSON.stringify({ breastMinutes: 12, formulaMl: 30, note: "原备注" }),
        caregiverId,
        "2026-08-20T08:00:00.000Z",
      );
      insertRevision.run(
        "legacy-revision-2",
        "legacy-feed",
        2,
        "feed",
        "2026-08-20T08:00:00.000Z",
        JSON.stringify({ breastMinutes: 12, formulaMl: 35, waterMl: 10, note: "更新备注" }),
        caregiverId,
        "2026-08-20T08:05:00.000Z",
      );
      database
        .prepare(
          `INSERT INTO record
            (id, household_id, baby_id, caregiver_id, type, occurred_at, status, version,
             created_at, updated_at)
           VALUES (?, ?, ?, ?, 'special_event', ?, 'active', 1, ?, ?)`,
        )
        .run(
          "legacy-event",
          householdId,
          babyId,
          caregiverId,
          "2026-08-20T09:00:00.000Z",
          "2026-08-20T09:00:00.000Z",
          "2026-08-20T09:00:00.000Z",
        );
      insertRevision.run(
        "legacy-event-revision-1",
        "legacy-event",
        1,
        "special_event",
        "2026-08-20T09:00:00.000Z",
        JSON.stringify({ eventType: "vaccination", note: "完成接种" }),
        caregiverId,
        "2026-08-20T09:00:00.000Z",
      );
      database.close();

      server = await spawnProdServer(directory);
      const catalog = await authorizedJson(
        server.base,
        `/api/record-types?householdId=${householdId}`,
        token,
      );
      const records = await authorizedJson(
        server.base,
        `/api/records?householdId=${householdId}&babyId=${babyId}&includeVoided=true`,
        token,
      );
      const versions = await authorizedJson(
        server.base,
        `/api/records/legacy-feed/versions?householdId=${householdId}`,
        token,
      );
      const legacyDefinition = catalog.data.recordTypes.find(
        (recordType: { typeKey: string }) => recordType.typeKey === "feed",
      );
      const diaperDefinition = catalog.data.recordTypes.find(
        (recordType: { typeKey: string }) => recordType.typeKey === "diaper",
      );
      const legacyEventDefinition = catalog.data.recordTypes.find(
        (recordType: { typeKey: string }) => recordType.typeKey === "special_event",
      );
      const reenable = await authorizedJson(
        server.base,
        `/api/record-types/${legacyDefinition.id}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({ householdId, enabled: true }),
        },
      );
      const createLegacy = await authorizedJson(server.base, "/api/records", token, {
        method: "POST",
        body: JSON.stringify({
          householdId,
          babyId,
          type: "feed",
          data: { formulaMl: 20, note: "不应新增" },
        }),
      });
      const renameLegacy = await authorizedJson(
        server.base,
        `/api/record-types/${legacyDefinition.id}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({ householdId, name: "不应改名" }),
        },
      );

      expect(catalog.status).toBe(200);
      expect(legacyDefinition).toMatchObject({
        typeKey: "feed",
        name: "旧版喂养",
        enabled: false,
      });
      expect(legacyDefinition.fields.map((field: { fieldKey: string }) => field.fieldKey)).toEqual(
        expect.arrayContaining(["breastMinutes", "formulaMl", "waterMl"]),
      );
      expect(diaperDefinition.fields).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fieldKey: "urineAmount",
            defaultValue: "large",
            options: expect.arrayContaining([
              expect.objectContaining({ optionKey: "large", isDefault: true }),
            ]),
          }),
        ]),
      );
      expect(legacyEventDefinition).toMatchObject({
        typeKey: "special_event",
        enabled: false,
        fields: [
          expect.objectContaining({
            fieldKey: "eventType",
            kind: "dictionary",
            options: expect.arrayContaining([
              expect.objectContaining({
                optionKey: "vaccination",
                label: "接种",
                enabled: true,
                isDefault: false,
              }),
            ]),
          }),
        ],
      });
      expect(records.data.records).toContainEqual(
        expect.objectContaining({
          id: "legacy-feed",
          status: "voided",
          version: 2,
          data: {
            breastMinutes: 12,
            formulaMl: 35,
            waterMl: 10,
            note: "更新备注",
          },
        }),
      );
      expect(
        versions.data.versions.map((version: { snapshot: { id: string } }) => version.snapshot.id),
      ).toEqual(["legacy-revision-2", "legacy-revision-1"]);
      expect(reenable.status).toBe(400);
      expect(createLegacy.status).toBe(400);
      expect(renameLegacy.status).toBe(400);
    } finally {
      if (server) await stopServer(server.server);
    }
  });
});
