import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "配置家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id as string;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("家庭配置与自定义字典", () => {
  it("服务端统一维护步进、聚合窗口和家庭自定义字典", async () => {
    const initial = await getJson(testServer.base, `/api/config?householdId=${householdId}`);
    expect(initial.status).toBe(200);
    expect(initial.data.config.mlStep).toBeNull();
    expect(initial.data.config.milkDefaultMl).toBeNull();
    expect(initial.data.config.waterDefaultMl).toBeNull();
    expect(initial.data.config.groupWindowMinutes).toBe(5);
    expect(initial.data.config.dictionaries.diaper_amount).toEqual([]);
    expect(initial.data.config.dictionaries.special_event).toEqual([]);

    const invalidDefaults = await sendJson(
      testServer.base,
      "/api/config",
      {
        householdId,
        mlStep: 10,
        milkDefaultMl: 20,
        waterDefaultMl: 15,
        groupWindowMinutes: 8,
      },
      "PUT",
    );
    expect(invalidDefaults.status).toBe(400);

    const updated = await sendJson(
      testServer.base,
      "/api/config",
      {
        householdId,
        mlStep: 10,
        milkDefaultMl: 20,
        waterDefaultMl: 10,
        groupWindowMinutes: 8,
      },
      "PUT",
    );
    expect(updated.status).toBe(200);
    expect(updated.data.config.mlStep).toBe(10);
    expect(updated.data.config.milkDefaultMl).toBe(20);
    expect(updated.data.config.waterDefaultMl).toBe(10);
    expect(updated.data.config.groupWindowMinutes).toBe(8);

    const medicineItem = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "special_event",
      itemKey: "medicine",
      label: "用药",
      sortOrder: 0,
    });
    expect(medicineItem.status).toBe(200);
    expect(medicineItem.data.item.sortOrder).toBe(0);

    const defaultResponse = await sendJson(
      testServer.base,
      `/api/dictionary/${medicineItem.data.item.id}`,
      { householdId, isDefault: true },
      "PATCH",
    );
    expect(defaultResponse.status).toBe(200);
    const dictionaryConfig = await getJson(
      testServer.base,
      `/api/dictionary?householdId=${householdId}`,
    );
    expect(
      dictionaryConfig.data.dictionaries.special_event.find(
        (item: { isDefault: boolean }) => item.isDefault,
      ).itemKey,
    ).toBe("medicine");

    const appointmentItem = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "special_event",
      itemKey: "appointment",
      label: "就医",
      sortOrder: 1,
    });
    const disabledAppointment = await sendJson(
      testServer.base,
      `/api/dictionary/${appointmentItem.data.item.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const backupItem = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "special_event",
      itemKey: "backup",
      label: "备用",
      sortOrder: 2,
    });
    expect(disabledAppointment.status).toBe(200);
    expect(backupItem.status).toBe(200);
    const deletedMedicine = await sendJson(
      testServer.base,
      `/api/dictionary/${medicineItem.data.item.id}?householdId=${householdId}`,
      undefined,
      "DELETE",
    );
    expect(deletedMedicine.status).toBe(200);
  });
});
