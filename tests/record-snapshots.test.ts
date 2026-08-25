import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let babyId = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "快照测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id;
  const baby = await postJson(testServer.base, "/api/babies", { householdId, name: "宝宝" });
  babyId = baby.data.baby.id;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("记录类型快照 API", () => {
  it("要求记录时间、允许空备注并在类型删除后保持完整含义", async () => {
    const typeResponse = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "用药",
      icon: "medication",
      fields: [
        { name: "剂量", kind: "number", required: true, unit: "mg", step: 0.5 },
        { name: "药名", kind: "text", required: true },
        {
          name: "方式",
          kind: "dictionary",
          options: [
            { optionKey: "oral", label: "口服", isDefault: true },
            { optionKey: "external", label: "外用" },
          ],
        },
      ],
    });
    const definition = typeResponse.data.recordType;
    const field = (name: string) =>
      definition.fields.find((item: { name: string }) => item.name === name)!;
    const missingTime = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      fieldValues: {
        [field("剂量").fieldKey]: 1,
        [field("药名").fieldKey]: "退烧药",
        [field("方式").fieldKey]: "oral",
      },
    });
    expect(missingTime.status).toBe(400);

    const coupledRemark = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      recordTime: "2026-08-24T08:30:00.000Z",
      fieldValues: {
        [field("剂量").fieldKey]: 1.5,
        [field("药名").fieldKey]: "退烧药",
        [field("方式").fieldKey]: "oral",
        remark: "备注必须独立传入",
      },
    });
    expect(coupledRemark.status).toBe(400);

    const created = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      recordTime: "2026-08-24T08:30:00.000Z",
      fieldValues: {
        [field("剂量").fieldKey]: 1.5,
        [field("药名").fieldKey]: "退烧药",
        [field("方式").fieldKey]: "oral",
      },
    });
    expect(created.status).toBe(200);
    expect(created.data.record).toMatchObject({
      recordTime: "2026-08-24T08:30:00.000Z",
      remark: null,
      currentVersion: 1,
      fieldValues: expect.objectContaining({ [field("剂量").fieldKey]: 1.5 }),
      recordTypeSnapshot: expect.objectContaining({
        name: "用药",
        icon: "medication",
        fields: expect.arrayContaining([
          expect.objectContaining({ name: "剂量", unit: "mg", step: 0.5 }),
          expect.objectContaining({ name: "方式", options: expect.any(Array) }),
        ]),
      }),
    });

    const editedType = await sendJson(
      testServer.base,
      `/api/record-types/${definition.id}`,
      { householdId, name: "新用药名称", icon: "star" },
      "PATCH",
    );
    expect(editedType.status).toBe(200);
    const deletedType = await sendJson(
      testServer.base,
      `/api/record-types/${definition.id}`,
      { householdId },
      "DELETE",
    );
    expect(deletedType.status).toBe(200);
    const records = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}`,
    );
    expect(records.data.records).toContainEqual(
      expect.objectContaining({
        id: created.data.record.id,
        recordTypeSnapshot: expect.objectContaining({ name: "用药", icon: "medication" }),
      }),
    );
    const boundedRecords = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}&from=2026-08-24T08:00:00.000Z&to=2026-08-24T09:00:00.000Z`,
    );
    expect(boundedRecords.data.records).toContainEqual(
      expect.objectContaining({ id: created.data.record.id }),
    );
  });

  it("版本历史沿用主记录快照而不复制作废状态", async () => {
    const typeResponse = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "睡眠",
      fields: [{ name: "时长", kind: "number", step: 1 }],
    });
    const definition = typeResponse.data.recordType;
    const fieldKey = definition.fields[0].fieldKey;
    const created = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      recordTime: "2026-08-24T09:00:00.000Z",
      remark: "上午小睡",
      fieldValues: { [fieldKey]: 30 },
    });
    const updated = await sendJson(
      testServer.base,
      `/api/records/${created.data.record.id}`,
      {
        householdId,
        expectedVersion: 1,
        recordTime: "2026-08-24T10:00:00.000Z",
        remark: "补记",
        fieldValues: { [fieldKey]: 45 },
      },
      "PATCH",
    );
    expect(updated.status).toBe(200);
    const versions = await getJson(
      testServer.base,
      `/api/records/${created.data.record.id}/versions?householdId=${householdId}`,
    );
    expect(versions.data.versions).toHaveLength(1);
    expect(versions.data.versions[0].snapshot).toMatchObject({ version: 1, remark: "上午小睡" });
    expect(versions.data.versions[0].snapshot.recordTypeSnapshot).toEqual(
      created.data.record.recordTypeSnapshot,
    );
    expect(versions.data.versions[0].snapshot).not.toHaveProperty("status");
  });

  it("没有填写可选字段时仍可只保存备注", async () => {
    const typeResponse = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "观察",
      fields: [{ name: "体重", kind: "number" }],
    });
    const recordResponse = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: typeResponse.data.recordType.typeKey,
      recordTime: "2026-08-24T11:00:00.000Z",
      remark: "状态良好",
      fieldValues: {},
    });

    expect(recordResponse.status).toBe(200);
    expect(recordResponse.data.record).toMatchObject({
      remark: "状态良好",
      fieldValues: {},
    });
  });
});
