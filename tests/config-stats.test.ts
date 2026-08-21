import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId = "";
let caregiverId = "";
let babyId = "";

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "配置统计家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id as string;
  caregiverId = household.data.caregiver.id as string;
  const baby = await postJson(testServer.base, "/api/babies", { householdId, name: "宝宝" });
  babyId = baby.data.baby.id as string;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("家庭配置与字典", () => {
  it("服务端统一维护步进、聚合窗口、排序和默认值", async () => {
    const initial = await getJson(testServer.base, `/api/config?householdId=${householdId}`);
    expect(initial.status).toBe(200);
    expect(initial.data.config.mlStep).toBe(5);
    expect(initial.data.config.groupWindowMinutes).toBe(5);
    expect(initial.data.config.dictionaries.diaper_amount[1].isDefault).toBe(true);

    const updated = await sendJson(
      testServer.base,
      "/api/config",
      { householdId, mlStep: 10, groupWindowMinutes: 8 },
      "PUT",
    );
    expect(updated.status).toBe(200);
    expect(updated.data.config.mlStep).toBe(10);
    expect(updated.data.config.groupWindowMinutes).toBe(8);

    const added = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "special_event",
      itemKey: "medicine",
      label: "用药",
      sortOrder: 0,
    });
    expect(added.status).toBe(200);
    expect(added.data.item.sortOrder).toBe(0);

    const setDefault = await sendJson(
      testServer.base,
      `/api/dictionary/${added.data.item.id}`,
      { householdId, isDefault: true },
      "PATCH",
    );
    expect(setDefault.status).toBe(200);
    const dictionary = await getJson(testServer.base, `/api/dictionary?householdId=${householdId}`);
    expect(
      dictionary.data.dictionaries.special_event.find(
        (item: { isDefault: boolean }) => item.isDefault,
      ).itemKey,
    ).toBe("medicine");

    const another = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "special_event",
      itemKey: "appointment",
      label: "就医",
      sortOrder: 1,
    });
    const disabled = await sendJson(
      testServer.base,
      `/api/dictionary/${another.data.item.id}`,
      { householdId, enabled: false },
      "PATCH",
    );
    expect(disabled.status).toBe(200);
    const remove = await sendJson(
      testServer.base,
      `/api/dictionary/${added.data.item.id}?householdId=${householdId}`,
      undefined,
      "DELETE",
    );
    expect(remove.status).toBe(200);
  });
});

describe("统计 API", () => {
  it("按自然日聚合有效记录并排除作废记录", async () => {
    const records = await Promise.all([
      postJson(testServer.base, "/api/records", {
        householdId,
        babyId,
        caregiverId,
        type: "feed",
        occurredAt: "2026-08-17T23:30:00.000Z",
        data: { formulaMl: 20, breastMinutes: 10 },
      }),
      postJson(testServer.base, "/api/records", {
        householdId,
        babyId,
        caregiverId,
        type: "feed",
        occurredAt: "2026-08-18T00:30:00.000Z",
        data: { formulaMl: 30 },
      }),
      postJson(testServer.base, "/api/records", {
        householdId,
        babyId,
        caregiverId,
        type: "diaper",
        occurredAt: "2026-08-18T01:00:00.000Z",
        data: { stoolAmount: "medium" },
      }),
      postJson(testServer.base, "/api/records", {
        householdId,
        babyId,
        caregiverId,
        type: "temperature",
        occurredAt: "2026-08-18T02:00:00.000Z",
        data: { celsius: 36.8 },
      }),
    ]);
    expect(records.every((response) => response.status === 200)).toBe(true);

    const voided = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-18T03:00:00.000Z",
      data: { formulaMl: 100 },
    });
    await postJson(testServer.base, `/api/records/${voided.data.record.id}/void`, {
      householdId,
      status: "voided",
      expectedVersion: 1,
    });

    const daily = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=day`,
    );
    expect(daily.status).toBe(200);
    expect(daily.data.stats).toHaveLength(2);
    const day17 = daily.data.stats.find(
      (bucket: { bucket: string }) => bucket.bucket === "2026-08-17",
    );
    const day18 = daily.data.stats.find(
      (bucket: { bucket: string }) => bucket.bucket === "2026-08-18",
    );
    expect(day17.formulaMl).toBe(20);
    expect(day17.breastMinutes).toBe(10);
    expect(day18.formulaMl).toBe(30);
    expect(day18.diaperCount).toBe(1);
    expect(day18.stoolCount).toBe(1);
    expect(day18.temperatureCount).toBe(1);
    expect(daily.data.recentTemperatures[0].celsius).toBe(36.8);

    const shanghaiDaily = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=day&timeZone=Asia%2FShanghai`,
    );
    expect(shanghaiDaily.data.stats).toHaveLength(1);
    expect(shanghaiDaily.data.stats[0].bucket).toBe("2026-08-18");

    const weekly = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=week`,
    );
    expect(weekly.status).toBe(200);
    expect(weekly.data.stats).toHaveLength(1);
    expect(weekly.data.stats[0].formulaMl).toBe(50);
    expect(weekly.data.stats[0].feedCount).toBe(2);
  });

  it("平均喂养间隔只使用喂养记录", async () => {
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-19T08:00:00.000Z",
      data: { formulaMl: 20 },
    });
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "diaper",
      occurredAt: "2026-08-19T08:30:00.000Z",
      data: { urineAmount: "medium" },
    });
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-19T09:00:00.000Z",
      data: { formulaMl: 30 },
    });

    const response = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=day&from=2026-08-19T00%3A00%3A00.000Z&to=2026-08-20T00%3A00%3A00.000Z`,
    );
    expect(response.status).toBe(200);
    const day19 = response.data.stats.find(
      (bucket: { bucket: string }) => bucket.bucket === "2026-08-19",
    );
    expect(day19.avgIntervalMinutes).toBe(60);
  });

  it("按请求时区计算跨周自然日", async () => {
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-23T15:30:00.000Z",
      data: { formulaMl: 20 },
    });
    await postJson(testServer.base, "/api/records", {
      householdId,
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-23T16:30:00.000Z",
      data: { formulaMl: 30 },
    });

    const response = await getJson(
      testServer.base,
      `/api/stats?householdId=${householdId}&babyId=${babyId}&granularity=week&timeZone=Asia%2FShanghai&from=2026-08-23T00%3A00%3A00.000Z&to=2026-08-25T00%3A00%3A00.000Z`,
    );
    expect(response.status).toBe(200);
    expect(response.data.stats.map((bucket: { bucket: string }) => bucket.bucket)).toEqual([
      "2026-W34",
      "2026-W35",
    ]);
  });
});
