import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let babyId = "";
let noteTypeKey = "";
let noteFieldKey = "";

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
  const noteType = await postJson(testServer.base, "/api/record-types", {
    householdId,
    name: "基础记录",
    fields: [{ name: "数值", kind: "number" }],
  });
  noteTypeKey = noteType.data.recordType.typeKey as string;
  noteFieldKey = noteType.data.recordType.fields[0].fieldKey as string;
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
      typeKey: string;
      name: string;
      fields: {
        fieldKey: string;
        name: string;
        options: { optionKey: string; label: string }[];
      }[];
    };
    expect(definition.name).toBe("用药");
    expect(definition).not.toHaveProperty("type_key");
    expect(definition.fields[0]).not.toHaveProperty("field_key");
    expect(definition.fields[2].options[0]).not.toHaveProperty("option_key");
    const fieldKey = (name: string) =>
      definition.fields.find((field) => field.name === name)?.fieldKey as string;
    const oral = definition.fields
      .find((field) => field.name === "方式")
      ?.options.find((option) => option.label === "口服")?.optionKey as string;

    const createdRecord = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      data: {
        [fieldKey("药名")]: "对乙酰氨基酚",
        [fieldKey("剂量")]: 2.5,
        [fieldKey("方式")]: oral,
        note: "体温 38.5°C 时服用",
      },
    });
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);

    expect(createdRecord.status).toBe(200);
    expect(createdRecord.data.record.type).toBe(definition.typeKey);
    expect(createdRecord.data.record.data[fieldKey("剂量")]).toBe(2.5);
    expect(
      catalog.data.recordTypes.some(
        (type: { typeKey: string }) => type.typeKey === definition.typeKey,
      ),
    ).toBe(true);
  });

  it("所有新记录都必须填写备注", async () => {
    const withoutNote = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: noteTypeKey,
      data: { [noteFieldKey]: 20 },
    });
    const withNote = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: noteTypeKey,
      data: { [noteFieldKey]: 20, note: "睡前奶" },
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
      typeKey: string;
      fields: {
        id: string;
        fieldKey: string;
        name: string;
        enabled: boolean;
        options: {
          id: string;
          optionKey: string;
          label: string;
          enabled: boolean;
          isDefault: boolean;
        }[];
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
      type: definition.typeKey,
      data: {
        [nameField.fieldKey]: "退烧药",
        [methodField.fieldKey]: oral.optionKey,
        note: "饭后",
      },
    });
    const changed = await sendJson(
      testServer.base,
      `/api/records/${existing.data.record.id}`,
      {
        householdId,
        expectedVersion: 1,
        data: {
          [nameField.fieldKey]: "外用药",
          [methodField.fieldKey]: external.optionKey,
          note: "改为外用",
        },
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
        data: {
          [nameField.fieldKey]: "退烧药",
          [methodField.fieldKey]: oral.optionKey,
          note: "恢复旧版本",
        },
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
      type: definition.typeKey,
      data: {
        [nameField.fieldKey]: "新药",
        [methodField.fieldKey]: oral.optionKey,
        note: "不应保存",
      },
    });
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);
    const retained = catalog.data.recordTypes.find(
      (recordType: { typeKey: string }) => recordType.typeKey === definition.typeKey,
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
        [nameField.fieldKey]: "退烧药",
        [methodField.fieldKey]: oral.optionKey,
        note: "恢复旧版本",
      },
    });
    expect(blockedLastOption.status).toBe(400);
    expect(disabledMethod.status).toBe(200);
    expect(disabledFinalOption.status).toBe(200);
    expect(blockedFieldEnable.status).toBe(400);
    expect(blocked.status).toBe(400);
    expect(retained.fields).toContainEqual(
      expect.objectContaining({ id: nameField.id, fieldKey: nameField.fieldKey, enabled: false }),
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
      typeKey: string;
      fields: { fieldKey: string }[];
    };
    const createdRecord = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: definition.typeKey,
      data: { [definition.fields[0].fieldKey]: 1.5, note: "遵医嘱" },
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
      type: definition.typeKey,
      data: { [definition.fields[0].fieldKey]: 2, note: "不应新增" },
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

  it("记录类型支持编辑、恢复、上下移动和永久删除且不影响已有记录", async () => {
    const sleepTypeResponse = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "睡眠",
      icon: "bedtime",
      fields: [],
    });
    const temperatureTypeResponse = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "体温记录",
      icon: "thermostat",
      fields: [],
    });
    const sleepTypeDefinition = sleepTypeResponse.data.recordType as {
      id: string;
      typeKey: string;
      name: string;
      icon: string;
    };
    const temperatureTypeDefinition = temperatureTypeResponse.data.recordType as {
      id: string;
      typeKey: string;
    };
    const savedSleepRecord = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      type: sleepTypeDefinition.typeKey,
      data: { note: "午睡" },
    });

    const editedSleepType = await sendJson(
      testServer.base,
      `/api/record-types/${sleepTypeDefinition.id}`,
      { householdId, name: "午睡", icon: "hotel" },
      "PATCH",
    );
    const disabledSleepType = await sendJson(
      testServer.base,
      `/api/record-types/${sleepTypeDefinition.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const restoredSleepType = await sendJson(
      testServer.base,
      `/api/record-types/${sleepTypeDefinition.id}`,
      { householdId, enabled: true },
      "PATCH",
    );
    const movedSleepTypeDown = await sendJson(
      testServer.base,
      `/api/record-types/${sleepTypeDefinition.id}/move`,
      { householdId, direction: "down" },
      "POST",
    );
    const movedSleepTypeUp = await sendJson(
      testServer.base,
      `/api/record-types/${sleepTypeDefinition.id}/move`,
      { householdId, direction: "up" },
      "POST",
    );
    const deletedTemperatureType = await sendJson(
      testServer.base,
      `/api/record-types/${temperatureTypeDefinition.id}`,
      { householdId },
      "DELETE",
    );
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);
    const records = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}`,
    );

    expect(editedSleepType.status).toBe(200);
    expect(editedSleepType.data.recordType).toMatchObject({ name: "午睡", icon: "hotel" });
    expect(disabledSleepType.data.recordType).toMatchObject({ enabled: false });
    expect(restoredSleepType.data.recordType).toMatchObject({ enabled: true });
    expect(movedSleepTypeDown.status).toBe(200);
    expect(movedSleepTypeUp.status).toBe(200);
    const typeIndex = (types: { id: string }[], id: string) =>
      types.findIndex((recordType) => recordType.id === id);
    expect(typeIndex(movedSleepTypeDown.data.recordTypes, sleepTypeDefinition.id)).toBeGreaterThan(
      typeIndex(movedSleepTypeDown.data.recordTypes, temperatureTypeDefinition.id),
    );
    expect(typeIndex(movedSleepTypeUp.data.recordTypes, sleepTypeDefinition.id)).toBeLessThan(
      typeIndex(movedSleepTypeUp.data.recordTypes, temperatureTypeDefinition.id),
    );
    expect(deletedTemperatureType.status).toBe(200);
    expect(catalog.data.recordTypes).toContainEqual(
      expect.objectContaining({ id: sleepTypeDefinition.id }),
    );
    expect(catalog.data.recordTypes).not.toContainEqual(
      expect.objectContaining({ id: temperatureTypeDefinition.id }),
    );
    expect(records.data.records).toContainEqual(
      expect.objectContaining({
        id: savedSleepRecord.data.record.id,
        type: sleepTypeDefinition.typeKey,
      }),
    );
  });
});
