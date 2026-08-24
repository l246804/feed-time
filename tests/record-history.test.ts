import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let babyId = "";
let recordId = "";
let fieldKey = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "历史版本测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id;
  const baby = await postJson(testServer.base, "/api/babies", { householdId, name: "宝宝" });
  babyId = baby.data.baby.id;
  const type = await postJson(testServer.base, "/api/record-types", {
    householdId,
    name: "体温",
    fields: [{ name: "温度", kind: "number", required: true, step: 0.1 }],
  });
  fieldKey = type.data.recordType.fields[0].fieldKey;
  const record = await postJson(testServer.base, "/api/records", {
    householdId,
    babyId,
    type: type.data.recordType.typeKey,
    recordTime: "2026-08-24T08:00:00.000Z",
    remark: "初始",
    fieldValues: { [fieldKey]: 36.5 },
  });
  recordId = record.data.record.id;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("记录编辑、历史与状态 API", () => {
  it("原子编辑、冲突保护、从历史恢复及作废恢复", async () => {
    const edited = await sendJson(
      testServer.base,
      `/api/records/${recordId}`,
      {
        householdId,
        expectedVersion: 1,
        recordTime: "2026-08-24T08:10:00.000Z",
        remark: "修改后",
        fieldValues: { [fieldKey]: 37.1 },
      },
      "PATCH",
    );
    expect(edited.status).toBe(200);
    expect(edited.data.record).toMatchObject({ currentVersion: 2, remark: "修改后" });

    const stale = await sendJson(
      testServer.base,
      `/api/records/${recordId}`,
      {
        householdId,
        expectedVersion: 1,
        recordTime: "2026-08-24T08:20:00.000Z",
        fieldValues: { [fieldKey]: 38 },
      },
      "PATCH",
    );
    expect(stale.status).toBe(409);

    const restored = await sendJson(
      testServer.base,
      `/api/records/${recordId}`,
      {
        householdId,
        expectedVersion: 2,
        recordTime: "2026-08-24T08:30:00.000Z",
        remark: "恢复初始内容",
        fieldValues: { [fieldKey]: 36.5 },
      },
      "PATCH",
    );
    expect(restored.status).toBe(200);
    expect(restored.data.record).toMatchObject({
      currentVersion: 3,
      fieldValues: { [fieldKey]: 36.5 },
    });

    const versions = await sendJson(
      testServer.base,
      `/api/records/${recordId}/versions?householdId=${householdId}`,
      undefined,
      "GET",
    );
    expect(
      versions.data.versions.map(
        (version: { snapshot: { version: number } }) => version.snapshot.version,
      ),
    ).toEqual([3, 2, 1]);

    const voided = await postJson(testServer.base, `/api/records/${recordId}/void`, {
      householdId,
      status: "voided",
      expectedVersion: 3,
    });
    expect(voided.data.record).toMatchObject({ status: "voided", currentVersion: 3 });
    const blockedEdit = await sendJson(
      testServer.base,
      `/api/records/${recordId}`,
      { householdId, expectedVersion: 3, fieldValues: { [fieldKey]: 39 } },
      "PATCH",
    );
    expect(blockedEdit.status).toBe(409);
    const active = await postJson(testServer.base, `/api/records/${recordId}/void`, {
      householdId,
      status: "active",
      expectedVersion: 3,
    });
    expect(active.data.record).toMatchObject({ status: "active", currentVersion: 3 });
  });
});
