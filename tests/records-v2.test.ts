import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let caregiverId = "";
let babyId = "";
let feedId = "";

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
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("统一记录 API", () => {
  it("支持混合喂养、其他记录类型和特殊事件备注校验", async () => {
    const feed = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      data: { breastMinutes: 10, formulaMl: 120, waterMl: 5, note: "早晨第一顿" },
    });
    const diaper = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "diaper",
      data: {
        urineAmount: "medium",
        stoolAmount: "small",
        stoolShape: "pasty",
        stoolColor: "yellow",
      },
    });
    const temperature = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "temperature",
      data: { celsius: 36.8, note: "起床后" },
    });
    const invalidSpecial = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "special_event",
      data: { eventType: "other" },
    });
    const invalidDictionary = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "special_event",
      data: { eventType: "not-configured", note: "不应保存" },
    });
    const special = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "special_event",
      data: { eventType: "other", note: "第一次尝试趴睡" },
    });

    feedId = feed.data.record.id;
    expect(feed.status).toBe(200);
    expect(feed.data.record.version).toBe(1);
    expect(feed.data.record.data.formulaMl).toBe(120);
    expect(feed.data.record.data.note).toBe("早晨第一顿");
    expect(diaper.status).toBe(200);
    expect(temperature.status).toBe(200);
    expect(invalidSpecial.status).toBe(400);
    expect(invalidDictionary.status).toBe(400);
    expect(special.status).toBe(200);
  });

  it("编辑追加不可变版本，陈旧版本返回 409", async () => {
    const edited = await sendJson(
      testServer.base,
      `/api/records/${feedId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 1,
        data: { breastMinutes: 10, formulaMl: 125, note: "补充备注" },
      },
      "PATCH",
    );
    const conflict = await sendJson(
      testServer.base,
      `/api/records/${feedId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 1,
        data: { formulaMl: 130 },
      },
      "PATCH",
    );
    const versions = await getJson(
      testServer.base,
      `/api/records/${feedId}/versions?householdId=${householdId}`,
    );

    expect(edited.status).toBe(200);
    expect(edited.data.record.version).toBe(2);
    expect(conflict.status).toBe(409);
    expect(versions.data.versions).toHaveLength(2);
    expect(versions.data.versions[0].snapshot.data.formulaMl).toBe(125);
    expect(versions.data.versions[1].snapshot.data.formulaMl).toBe(120);
    expect(versions.data.versions[0].snapshot.status).toBeUndefined();
  });

  it("停用字典项后仍可编辑保留该值的已有记录", async () => {
    const created = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "diaper",
      data: { urineAmount: "large" },
    });
    const config = await getJson(testServer.base, `/api/config?householdId=${householdId}`);
    const large = config.data.config.dictionaries.diaper_amount.find(
      (item: { itemKey: string }) => item.itemKey === "large",
    );
    const firstEdit = await sendJson(
      testServer.base,
      `/api/records/${created.data.record.id}`,
      {
        householdId,
        expectedVersion: 1,
        data: { urineAmount: "medium", note: "改为当前启用值" },
      },
      "PATCH",
    );
    const disabled = await sendJson(
      testServer.base,
      `/api/dictionary/${large.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const deleteReferenced = await sendJson(
      testServer.base,
      `/api/dictionary/${large.id}?householdId=${householdId}`,
      undefined,
      "DELETE",
    );
    const afterDelete = await getJson(testServer.base, `/api/config?householdId=${householdId}`);
    const addedDisabled = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "diaper_amount",
      itemKey: "legacy-only",
      label: "历史值",
      sortOrder: 10,
    });
    await sendJson(
      testServer.base,
      `/api/dictionary/${addedDisabled.data.item.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    const edited = await sendJson(
      testServer.base,
      `/api/records/${created.data.record.id}`,
      {
        householdId,
        expectedVersion: 2,
        data: { urineAmount: "large", note: "补充说明" },
      },
      "PATCH",
    );
    const replacedWithDisabled = await sendJson(
      testServer.base,
      `/api/records/${created.data.record.id}`,
      {
        householdId,
        expectedVersion: 3,
        data: { urineAmount: "legacy-only", note: "不应替换为停用项" },
      },
      "PATCH",
    );

    expect(created.status).toBe(200);
    expect(firstEdit.status).toBe(200);
    expect(disabled.status).toBe(200);
    expect(deleteReferenced.status).toBe(200);
    expect(
      afterDelete.data.config.dictionaries.diaper_amount.find(
        (item: { id: string }) => item.id === large.id,
      ).enabled,
    ).toBe(false);
    expect(edited.status).toBe(200);
    expect(edited.data.record.version).toBe(3);
    expect(edited.data.record.data.urineAmount).toBe("large");
    expect(edited.data.record.data.note).toBe("补充说明");
    expect(replacedWithDisabled.status).toBe(400);
  });

  it("作废和恢复只切换当前状态，不增加版本，并保护内容编辑", async () => {
    const voided = await postJson(testServer.base, `/api/records/${feedId}/void`, {
      householdId,
      status: "voided",
      expectedVersion: 2,
    });
    const blockedEdit = await sendJson(
      testServer.base,
      `/api/records/${feedId}`,
      {
        householdId,
        caregiverId,
        expectedVersion: 2,
        data: { formulaMl: 130 },
      },
      "PATCH",
    );
    const restored = await postJson(testServer.base, `/api/records/${feedId}/void`, {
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
    expect(all.data.records.some((record: { id: string }) => record.id === feedId)).toBe(true);
    expect(
      activeOnly.data.records.every((record: { status: string }) => record.status === "active"),
    ).toBe(true);
  });
});
