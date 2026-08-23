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
    name: "动态记录测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id as string;
  const baby = await postJson(testServer.base, "/api/babies", { householdId, name: "宝宝" });
  babyId = baby.data.baby.id as string;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("动态记录类型 API", () => {
  it("家庭可以定义数值、文本和字典字段并立即用它创建记录", async () => {
    const createdType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "用药",
      fields: [
        { name: "药名", kind: "text", required: true },
        { name: "剂量", kind: "number", required: true, unit: "ml", step: 0.5 },
        { name: "方式", kind: "dictionary", required: true, options: ["口服", "外用"] },
      ],
    });

    expect(createdType.status).toBe(200);
    const definition = createdType.data.recordType as {
      key: string;
      name: string;
      fields: { key: string; name: string; options: { key: string; label: string }[] }[];
    };
    expect(definition.name).toBe("用药");
    const fieldKey = (name: string) =>
      definition.fields.find((field) => field.name === name)?.key as string;
    const oral = definition.fields
      .find((field) => field.name === "方式")
      ?.options.find((option) => option.label === "口服")?.key as string;

    const createdRecord = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      data: {
        [fieldKey("药名")]: "对乙酰氨基酚",
        [fieldKey("剂量")]: 2.5,
        [fieldKey("方式")]: oral,
        note: "体温 38.5°C 时服用",
      },
    });
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);

    expect(createdRecord.status).toBe(200);
    expect(createdRecord.data.record.type).toBe(definition.key);
    expect(createdRecord.data.record.data[fieldKey("剂量")]).toBe(2.5);
    expect(
      catalog.data.recordTypes.some((type: { key: string }) => type.key === definition.key),
    ).toBe(true);
  });

  it("所有新记录都必须填写备注", async () => {
    const withoutNote = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: "formula",
      data: { amountMl: 20 },
    });
    const withNote = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: "formula",
      data: { amountMl: 20, note: "睡前奶" },
    });

    expect(withoutNote.status).toBe(400);
    expect(withNote.status).toBe(200);
  });

  it("旧版记录类型只读，不能新增或重新启用", async () => {
    const blocked = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: "feed",
      data: { breastMinutes: 12, formulaMl: 30, note: "不应新增" },
    });
    const blockedEvent = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: "special_event",
      data: { eventType: "other", note: "不应新增" },
    });

    expect(blocked.status).toBe(400);
    expect(blockedEvent.status).toBe(400);
  });

  it("字段和字典选项可以软停用并继续解释历史值", async () => {
    const createdType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "服药",
      fields: [
        { name: "药名", kind: "text" },
        { name: "方式", kind: "dictionary", options: ["口服", "外用"] },
      ],
    });
    const definition = createdType.data.recordType as {
      key: string;
      fields: {
        id: string;
        key: string;
        name: string;
        enabled: boolean;
        options: { id: string; key: string; label: string; enabled: boolean; isDefault: boolean }[];
      }[];
    };
    const nameField = definition.fields.find((field) => field.name === "药名")!;
    const methodField = definition.fields.find((field) => field.name === "方式")!;
    const oral = methodField.options.find((option) => option.label === "口服")!;
    const external = methodField.options.find((option) => option.label === "外用")!;
    expect(methodField.options.every((option) => !option.isDefault)).toBe(true);

    const existing = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      data: { [nameField.key]: "退烧药", [methodField.key]: oral.key, note: "饭后" },
    });
    const changed = await sendJson(
      testServer.base,
      `/api/records/${existing.data.record.id}`,
      {
        householdId,
        expectedVersion: 1,
        data: { [nameField.key]: "外用药", [methodField.key]: external.key, note: "改为外用" },
      },
      "PATCH",
    );
    const disabledField = await sendJson(
      testServer.base,
      `/api/record-fields/${nameField.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const disabledOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${oral.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const restored = await sendJson(
      testServer.base,
      `/api/records/${existing.data.record.id}`,
      {
        householdId,
        expectedVersion: 2,
        data: { [nameField.key]: "退烧药", [methodField.key]: oral.key, note: "恢复旧版本" },
      },
      "PATCH",
    );
    const blockedLastOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${external.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const disabledMethod = await sendJson(
      testServer.base,
      `/api/record-fields/${methodField.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const disabledFinalOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${external.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const blockedFieldEnable = await sendJson(
      testServer.base,
      `/api/record-fields/${methodField.id}`,
      { householdId, enabled: true },
      "PATCH",
    );
    const blocked = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      data: { [nameField.key]: "新药", [methodField.key]: oral.key, note: "不应保存" },
    });
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);
    const retained = catalog.data.recordTypes.find(
      (recordType: { key: string }) => recordType.key === definition.key,
    );

    expect(disabledField.data.recordType.fields).toContainEqual(
      expect.objectContaining({ id: nameField.id, enabled: false }),
    );
    expect(disabledOption.data.recordType.fields).toContainEqual(
      expect.objectContaining({
        id: methodField.id,
        options: expect.arrayContaining([expect.objectContaining({ id: oral.id, enabled: false })]),
      }),
    );
    expect(changed.status).toBe(200);
    expect(restored.status).toBe(200);
    expect(restored.data.record).toMatchObject({
      version: 3,
      data: {
        [nameField.key]: "退烧药",
        [methodField.key]: oral.key,
        note: "恢复旧版本",
      },
    });
    expect(blockedLastOption.status).toBe(400);
    expect(disabledMethod.status).toBe(200);
    expect(disabledFinalOption.status).toBe(200);
    expect(blockedFieldEnable.status).toBe(400);
    expect(blocked.status).toBe(400);
    expect(retained.fields).toContainEqual(
      expect.objectContaining({ id: nameField.id, key: nameField.key, enabled: false }),
    );
  });

  it("停用类型后禁止新增但保留已有记录和定义", async () => {
    const createdType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "吸氧",
      fields: [{ name: "流量", kind: "number", unit: "L/min", step: 0.5 }],
    });
    const definition = createdType.data.recordType as {
      id: string;
      key: string;
      fields: { key: string }[];
    };
    const createdRecord = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      data: { [definition.fields[0].key]: 1.5, note: "遵医嘱" },
    });
    const disabled = await sendJson(
      testServer.base,
      `/api/record-types/${definition.id}`,
      { householdId, name: "吸氧记录", enabled: false },
      "PATCH",
    );
    const rejectedLongName = await sendJson(
      testServer.base,
      `/api/record-types/${definition.id}`,
      { householdId, name: "很".repeat(41) },
      "PATCH",
    );
    const blocked = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      data: { [definition.fields[0].key]: 2, note: "不应新增" },
    });
    const records = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}`,
    );

    expect(disabled.status).toBe(200);
    expect(disabled.data.recordType).toMatchObject({ name: "吸氧记录", enabled: false });
    expect(rejectedLongName.status).toBe(400);
    expect(blocked.status).toBe(400);
    expect(
      records.data.records.some(
        (record: { id: string }) => record.id === createdRecord.data.record.id,
      ),
    ).toBe(true);
  });

  it("统计自动汇总任意类型的记录数和数值字段", async () => {
    const createdType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "睡眠",
      fields: [
        { name: "时长", kind: "number", required: true, unit: "分钟", step: 1 },
        { name: "状态", kind: "text" },
      ],
    });
    const definition = createdType.data.recordType as {
      key: string;
      name: string;
      fields: { key: string; name: string }[];
    };
    const durationKey = definition.fields.find((field) => field.name === "时长")?.key as string;
    const stateKey = definition.fields.find((field) => field.name === "状态")?.key as string;

    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      occurredAt: "2026-08-23T08:00:00.000Z",
      data: { [durationKey]: 40, [stateKey]: "安稳", note: "上午小睡" },
    });
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.key,
      occurredAt: "2026-08-23T10:00:00.000Z",
      data: { [durationKey]: 20, note: "短暂补觉" },
    });

    const response = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=day&from=2026-08-23T00%3A00%3A00.000Z&to=2026-08-24T00%3A00%3A00.000Z`,
    );
    const total = response.data.totals.find(
      (candidate: { typeKey: string }) => candidate.typeKey === definition.key,
    );
    const day = response.data.stats[0].types.find(
      (candidate: { typeKey: string }) => candidate.typeKey === definition.key,
    );

    expect(response.status).toBe(200);
    expect(total).toMatchObject({ name: "睡眠", count: 2 });
    expect(total.numericTotals).toEqual([
      { fieldKey: durationKey, name: "时长", unit: "分钟", total: 60 },
    ]);
    expect(day).toEqual(total);
  });
});
