import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let babyId: string;
let caregiverId: string;

function localIso(year: number, month: number, day: number, hour: number, minute: number): string {
  return new Date(year, month, day, hour, minute).toISOString();
}

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "统计家",
    nickname: "妈妈",
  });
  caregiverId = household.data.caregiver.id as string;
  const baby = await postJson(testServer.base, "/api/babies", {
    householdId: household.data.household.id,
    name: "团团",
  });
  babyId = baby.data.baby.id as string;
});

afterAll(async () => {
  if (testServer) await stopServer(testServer.server);
});

describe("统计 API", () => {
  it("按自然日聚合（0 点切日）并排除作废记录", async () => {
    // 8-17 23:30（本地）：亲喂 20 分钟 + 大便尿布
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: localIso(2026, 7, 17, 23, 30),
      data: { breast_min: 20 },
    });
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "diaper",
      occurredAt: localIso(2026, 7, 17, 23, 40),
      data: { stool_amount: "多", stool_shape: "软", stool_color: "黄" },
    });
    // 8-18 00:30（本地）：奶粉 120 + 水 10
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: localIso(2026, 7, 18, 0, 30),
      data: { milk_ml: 120, water_ml: 10 },
    });
    // 8-18 02:30（本地）：奶粉 60；8-18 03:00：小便尿布；8-18 04:00：体温
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: localIso(2026, 7, 18, 2, 30),
      data: { milk_ml: 60 },
    });
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "diaper",
      occurredAt: localIso(2026, 7, 18, 3, 0),
      data: { urine_amount: "中" },
    });
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "temperature",
      occurredAt: localIso(2026, 7, 18, 4, 0),
      data: { celsius: 36.8 },
    });
    // 作废记录：8-18 05:00 奶粉 999（不应计入）
    const voided = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: localIso(2026, 7, 18, 5, 0),
      data: { milk_ml: 999 },
    });
    await postJson(testServer.base, `/api/records/${voided.data.record.id}/void`, {});

    const { status, data } = await getJson(testServer.base, `/api/stats?babyId=${babyId}`);
    expect(status).toBe(200);
    expect(data.stats).toHaveLength(2);

    const day17 = data.stats.find((b: { bucket: string }) => b.bucket.endsWith("08-17"));
    const day18 = data.stats.find((b: { bucket: string }) => b.bucket.endsWith("08-18"));
    expect(day17.milkMl).toBe(0);
    expect(day17.breastMin).toBe(20);
    expect(day17.feedCount).toBe(1);
    expect(day17.diaperCount).toBe(1);
    expect(day17.stoolCount).toBe(1);

    expect(day18.milkMl).toBe(180);
    expect(day18.waterMl).toBe(10);
    expect(day18.feedCount).toBe(2);
    expect(day18.avgIntervalMinutes).toBe(90);
    expect(day18.maxIntervalMinutes).toBe(120);
    expect(day18.diaperCount).toBe(1);
    expect(day18.stoolCount).toBe(0);
    expect(day18.temperatureCount).toBe(1);

    expect(data.recentTemperatures).toHaveLength(1);
    expect(data.recentTemperatures[0].celsius).toBe(36.8);
  });

  it("按周聚合（周一起）", async () => {
    const { status, data } = await getJson(
      testServer.base,
      `/api/stats?babyId=${babyId}&granularity=week`,
    );
    expect(status).toBe(200);
    expect(data.stats).toHaveLength(1);
    expect(data.stats[0].milkMl).toBe(180);
    expect(data.stats[0].feedCount).toBe(3);
    expect(data.stats[0].diaperCount).toBe(2);
  });
});
