import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "字段生命周期测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("记录字段和字典选项生命周期 API", () => {
  it("覆盖三种字段、默认值、编辑换身份、排序、启停和删除", async () => {
    const created = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "用药",
      fields: [
        { name: "剂量", kind: "number", required: true, unit: "mg", step: 0.5, defaultValue: 1 },
        { name: "药名", kind: "text" },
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
    expect(created.status).toBe(200);
    const type = created.data.recordType;
    expect(type.fields.map((field: { kind: string }) => field.kind)).toEqual([
      "number",
      "text",
      "dictionary",
    ]);
    expect(type.fields[0]).toMatchObject({ defaultValue: 1, step: 0.5, unit: "mg" });
    const numberField = type.fields[0];
    const textField = type.fields[1];
    const dictionaryField = type.fields[2];
    expect(dictionaryField.options[0]).toMatchObject({ optionKey: "oral", isDefault: true });

    const extra = await postJson(testServer.base, "/api/record-fields", {
      householdId,
      recordTypeId: type.id,
      name: "次数",
      kind: "number",
      step: 1,
      defaultValue: 2,
    });
    expect(extra.status).toBe(200);
    const extraField = extra.data.recordType.fields.at(-1);

    const duplicateCreate = await postJson(testServer.base, "/api/record-fields", {
      householdId,
      recordTypeId: type.id,
      name: "剂量",
      kind: "text",
    });
    expect(duplicateCreate.status).toBe(400);

    const duplicateUpdate = await sendJson(
      testServer.base,
      `/api/record-fields/${textField.id}`,
      { householdId, name: "剂量" },
      "PATCH",
    );
    expect(duplicateUpdate.status).toBe(400);

    const editedText = await sendJson(
      testServer.base,
      `/api/record-fields/${textField.id}`,
      { householdId, name: "药品名称", kind: "text", required: true },
      "PATCH",
    );
    expect(editedText.data.recordType.fields).toContainEqual(
      expect.objectContaining({ id: textField.id, name: "药品名称", required: true }),
    );

    const renamedDictionary = await sendJson(
      testServer.base,
      `/api/record-fields/${dictionaryField.id}`,
      { householdId, name: "给药方式" },
      "PATCH",
    );
    const preservedOptions = renamedDictionary.data.recordType.fields.find(
      (field: { id: string }) => field.id === dictionaryField.id,
    ).options;
    expect(preservedOptions).toEqual(dictionaryField.options);

    const changedKind = await sendJson(
      testServer.base,
      `/api/record-fields/${extraField.id}`,
      { householdId, name: "次数说明", kind: "text" },
      "PATCH",
    );
    if (changedKind.status !== 200) throw new Error(JSON.stringify(changedKind.data));
    const changedField = changedKind.data.recordType.fields.find(
      (field: { name: string }) => field.name === "次数说明",
    );
    expect(changedField.id).not.toBe(extraField.id);
    expect(changedField.kind).toBe("text");

    const moved = await sendJson(
      testServer.base,
      `/api/record-fields/${numberField.id}/move`,
      { householdId, direction: "down" },
      "POST",
    );
    expect(
      moved.data.recordType.fields.findIndex(
        (field: { id: string }) => field.id === numberField.id,
      ),
    ).toBe(1);

    const disabled = await sendJson(
      testServer.base,
      `/api/record-fields/${numberField.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    expect(disabled.data.recordType.fields).toContainEqual(
      expect.objectContaining({ id: numberField.id, enabled: false }),
    );
    const restored = await sendJson(
      testServer.base,
      `/api/record-fields/${numberField.id}`,
      { householdId, enabled: true },
      "PATCH",
    );
    expect(restored.data.recordType.fields).toContainEqual(
      expect.objectContaining({ id: numberField.id, enabled: true }),
    );

    const option = dictionaryField.options[1];
    const newOption = await postJson(testServer.base, "/api/record-field-options", {
      householdId,
      recordFieldId: dictionaryField.id,
      optionKey: "sublingual",
      label: "舌下",
    });
    expect(
      newOption.data.recordType.fields.find(
        (field: { id: string }) => field.id === dictionaryField.id,
      ).options,
    ).toHaveLength(3);
    const editedOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${option.id}`,
      { householdId, label: "外用（局部）", isDefault: true },
      "PATCH",
    );
    const editedDictionary = editedOption.data.recordType.fields.find(
      (field: { id: string }) => field.id === dictionaryField.id,
    );
    expect(editedDictionary.options).toContainEqual(
      expect.objectContaining({ id: option.id, label: "外用（局部）", isDefault: true }),
    );
    const movedOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${option.id}/move`,
      { householdId, direction: "up" },
      "POST",
    );
    expect(
      movedOption.data.recordType.fields.find(
        (field: { id: string }) => field.id === dictionaryField.id,
      ).options[0].id,
    ).toBe(option.id);
    const disabledOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${option.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    expect(
      disabledOption.data.recordType.fields.find(
        (field: { id: string }) => field.id === dictionaryField.id,
      ).options,
    ).toContainEqual(expect.objectContaining({ id: option.id, enabled: false, isDefault: false }));
    const restoredOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${option.id}`,
      { householdId, enabled: true },
      "PATCH",
    );
    expect(
      restoredOption.data.recordType.fields.find(
        (field: { id: string }) => field.id === dictionaryField.id,
      ).options,
    ).toContainEqual(expect.objectContaining({ id: option.id, enabled: true }));
    const deletedOption = await sendJson(
      testServer.base,
      `/api/record-field-options/${option.id}`,
      { householdId },
      "DELETE",
    );
    expect(
      deletedOption.data.recordType.fields.find(
        (field: { id: string }) => field.id === dictionaryField.id,
      ).options,
    ).not.toContainEqual(expect.objectContaining({ id: option.id }));
    const deletedField = await sendJson(
      testServer.base,
      `/api/record-fields/${changedField.id}`,
      { householdId },
      "DELETE",
    );
    expect(deletedField.data.recordType.fields).not.toContainEqual(
      expect.objectContaining({ id: changedField.id }),
    );

    const singleOptionType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "单选项",
      fields: [{ name: "方式", kind: "dictionary", options: [{ label: "唯一" }] }],
    });
    const singleOption = singleOptionType.data.recordType.fields[0].options[0];
    const blockedDelete = await sendJson(
      testServer.base,
      `/api/record-field-options/${singleOption.id}`,
      { householdId },
      "DELETE",
    );
    expect(blockedDelete.status).toBe(400);
  });

  it("拒绝无效步进、默认值、空字典和重复选项", async () => {
    const invalidType = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "无效配置",
      fields: [{ name: "剂量", kind: "number", step: 0, defaultValue: 1 }],
    });
    const emptyDictionary = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "空字典",
      fields: [{ name: "方式", kind: "dictionary", options: [] }],
    });
    const duplicateDictionary = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "重复字典",
      fields: [{ name: "方式", kind: "dictionary", options: ["口服", "口服"] }],
    });
    expect(invalidType.status).toBe(400);
    expect(emptyDictionary.status).toBe(400);
    expect(duplicateDictionary.status).toBe(400);
  });
});
