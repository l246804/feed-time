import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let caregiverId = "";
let babyId = "";
let formulaId = "";
let formulaTypeKey = "";
let formulaFieldKey = "";
let diaperTypeId = "";
let diaperTypeKey = "";
let diaperFieldKeys = {
  urineAmount: "",
  stoolAmount: "",
  stoolShape: "",
  stoolColor: "",
};
let diaperOptionKeys = {
  small: "",
  medium: "",
  pasty: "",
  yellow: "",
};
let temperatureTypeKey = "";
let temperatureFieldKey = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "记录测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id;
  caregiverId = household.data.caregiver.id;
  const baby = await postJson(testServer.base, "/api/babies", { householdId, name: "宝宝" });
  babyId = baby.data.baby.id;

  const formula = await postJson(testServer.base, "/api/record-types", {
    householdId,
    name: "奶粉",
    fields: [{ name: "奶量", kind: "number", required: true, unit: "ml", step: 5 }],
  });
  formulaTypeKey = formula.data.recordType.typeKey;
  formulaFieldKey = formula.data.recordType.fields[0].fieldKey;

  const diaper = await postJson(testServer.base, "/api/record-types", {
    householdId,
    name: "尿布",
    fields: [
      { name: "小便量", kind: "dictionary", options: ["少", "中", "多"] },
      { name: "大便量", kind: "dictionary", options: ["少", "中"] },
      { name: "大便形状", kind: "dictionary", options: ["稀", "糊"] },
      { name: "大便颜色", kind: "dictionary", options: ["黄", "绿"] },
    ],
  });
  diaperTypeId = diaper.data.recordType.id;
  diaperTypeKey = diaper.data.recordType.typeKey;
  const diaperFields = diaper.data.recordType.fields as Array<{
    name: string;
    fieldKey: string;
    options: Array<{ label: string; optionKey: string }>;
  }>;
  diaperFieldKeys = Object.fromEntries(
    diaperFields.map((field) => [
      (
        {
          小便量: "urineAmount",
          大便量: "stoolAmount",
          大便形状: "stoolShape",
          大便颜色: "stoolColor",
        } as const
      )[field.name],
      field.fieldKey,
    ]),
  ) as typeof diaperFieldKeys;
  diaperOptionKeys = {
    small: diaperFields[0].options.find((option) => option.label === "少")!.optionKey,
    medium: diaperFields[0].options.find((option) => option.label === "中")!.optionKey,
    pasty: diaperFields[2].options.find((option) => option.label === "糊")!.optionKey,
    yellow: diaperFields[3].options.find((option) => option.label === "黄")!.optionKey,
  };

  const temperature = await postJson(testServer.base, "/api/record-types", {
    householdId,
    name: "体温",
    fields: [{ name: "体温", kind: "number", required: true, unit: "°C", step: 0.1 }],
  });
  temperatureTypeKey = temperature.data.recordType.typeKey;
  temperatureFieldKey = temperature.data.recordType.fields[0].fieldKey;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("统一记录 API", () => {
  it("支持配置的记录类型并校验备注和字典值", async () => {
    const formula = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: formulaTypeKey,
      data: { [formulaFieldKey]: 120, note: "早晨第一顿" },
    });
    const diaper = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: diaperTypeKey,
      data: {
        [diaperFieldKeys.urineAmount]: "中",
        [diaperFieldKeys.stoolAmount]: "少",
        [diaperFieldKeys.stoolShape]: "糊",
        [diaperFieldKeys.stoolColor]: "黄",
        note: "晨间更换",
      },
    });
    const temperature = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: temperatureTypeKey,
      data: { [temperatureFieldKey]: 36.8, note: "起床后" },
    });
    const missingNote = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: formulaTypeKey,
      data: { [formulaFieldKey]: 30 },
    });
    const invalidDictionary = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: diaperTypeKey,
      data: { [diaperFieldKeys.urineAmount]: "not-configured", note: "不应保存" },
    });

    formulaId = formula.data.record.id;
    expect(formula.status).toBe(200);
    expect(formula.data.record.version).toBe(1);
    expect(formula.data.record.data[formulaFieldKey]).toBe(120);
    expect(formula.data.record.data.note).toBe("早晨第一顿");
    expect(diaper.status).toBe(200);
    expect(temperature.status).toBe(200);
    expect(missingNote.status).toBe(400);
    expect(invalidDictionary.status).toBe(400);
  });

  it("编辑追加不可变版本，陈旧版本返回 409", async () => {
    const edited = await sendJson(
      testServer.base,
      `/api/records/${formulaId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 1,
        data: { [formulaFieldKey]: 125, note: "补充备注" },
      },
      "PATCH",
    );
    const conflict = await sendJson(
      testServer.base,
      `/api/records/${formulaId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 1,
        data: { [formulaFieldKey]: 130, note: "陈旧编辑" },
      },
      "PATCH",
    );
    const versions = await getJson(
      testServer.base,
      `/api/records/${formulaId}/versions?householdId=${householdId}`,
    );

    expect(edited.status).toBe(200);
    expect(edited.data.record.version).toBe(2);
    expect(conflict.status).toBe(409);
    expect(versions.data.versions).toHaveLength(2);
    expect(versions.data.versions[0].snapshot.data[formulaFieldKey]).toBe(125);
    expect(versions.data.versions[1].snapshot.data[formulaFieldKey]).toBe(120);
    expect(versions.data.versions[0].snapshot.status).toBeUndefined();
  });

  it("停用记录类型后仍可编辑已有记录，但不能继续新增", async () => {
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);
    expect(catalog.data.recordTypes).toContainEqual(
      expect.objectContaining({ id: diaperTypeId, typeKey: diaperTypeKey }),
    );
    const created = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: diaperTypeKey,
      data: { [diaperFieldKeys.urineAmount]: diaperOptionKeys.medium, note: "更换前" },
    });
    const disabled = await sendJson(
      testServer.base,
      `/api/record-types/${diaperTypeId}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const edited = await sendJson(
      testServer.base,
      `/api/records/${created.data.record.id}`,
      {
        householdId,
        expectedVersion: 1,
        data: { [diaperFieldKeys.urineAmount]: diaperOptionKeys.medium, note: "补充说明" },
      },
      "PATCH",
    );
    const blocked = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: diaperTypeKey,
      data: { [diaperFieldKeys.urineAmount]: diaperOptionKeys.small, note: "不应新增" },
    });

    expect(created.status).toBe(200);
    expect(disabled.status).toBe(200);
    expect(edited.status).toBe(200);
    expect(edited.data.record.version).toBe(2);
    expect(edited.data.record.data[diaperFieldKeys.urineAmount]).toBe(diaperOptionKeys.medium);
    expect(edited.data.record.data.note).toBe("补充说明");
    expect(blocked.status).toBe(400);
  });

  it("作废和恢复只切换当前状态，不增加版本，并保护内容编辑", async () => {
    const voided = await postJson(testServer.base, `/api/records/${formulaId}/void`, {
      householdId,
      status: "voided",
      expectedVersion: 2,
    });
    const blockedEdit = await sendJson(
      testServer.base,
      `/api/records/${formulaId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 2,
        data: { [formulaFieldKey]: 130, note: "作废后不应编辑" },
      },
      "PATCH",
    );
    const restored = await postJson(testServer.base, `/api/records/${formulaId}/void`, {
      householdId,
      status: "active",
      expectedVersion: 2,
    });
    const all = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}&includeVoided=true`,
    );
    const activeOnly = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${babyId}&includeVoided=false`,
    );

    expect(voided.status).toBe(200);
    expect(voided.data.record.status).toBe("voided");
    expect(voided.data.record.version).toBe(2);
    expect(blockedEdit.status).toBe(409);
    expect(restored.data.record.status).toBe("active");
    expect(restored.data.record.version).toBe(2);
    expect(all.data.records.some((record: { id: string }) => record.id === formulaId)).toBe(true);
    expect(
      activeOnly.data.records.every((record: { status: string }) => record.status === "active"),
    ).toBe(true);
  });
});
