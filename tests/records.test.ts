import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let babyId: string;
let caregiverId: string;

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  const household = await postJson(testServer.base, "/api/households", {
    name: "记录家",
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

describe("记录 API", () => {
  it("创建喂养记录：默认当前时间、字段校验、带记录人昵称", async () => {
    const { status, data } = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      data: { milk_ml: 90, note: "AD 已吃" },
    });
    expect(status).toBe(200);
    const record = data.record;
    expect(record.version).toBe(1);
    expect(record.status).toBe("active");
    expect(record.caregiverNickname).toBe("妈妈");
    expect(record.data.milk_ml).toBe(90);
    expect(record.data.note).toBe("AD 已吃");
    expect(Math.abs(Date.now() - Date.parse(record.occurredAt))).toBeLessThan(60_000);
  });

  it("支持补记：occurredAt 回填并保留", async () => {
    const backfill = "2026-08-17T02:00:00.000Z";
    const { status, data } = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: backfill,
      data: { milk_ml: 60 },
    });
    expect(status).toBe(200);
    expect(data.record.occurredAt).toBe(backfill);
  });

  it("混合喂养：同一条记录同时含亲喂/瓶喂母乳/奶粉/水/辅食", async () => {
    const { status, data } = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      data: { breast_min: 10, bottle_ml: 80, milk_ml: 90, water_ml: 20, solid_count: 1 },
    });
    expect(status).toBe(200);
    expect(data.record.data).toMatchObject({
      breast_min: 10,
      bottle_ml: 80,
      milk_ml: 90,
      water_ml: 20,
      solid_count: 1,
    });
  });

  it("校验失败：未知字段/负数/空数据/非法类型返回 400", async () => {
    const cases = [{ data: { milk_ml: 90, nonsense: 1 } }, { data: { milk_ml: -5 } }, { data: {} }];
    for (const extra of cases) {
      const res = await postJson(testServer.base, "/api/records", {
        babyId,
        caregiverId,
        type: "feed",
        ...extra,
      });
      expect(res.status).toBe(400);
    }
    const badType = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "sleep",
      data: { milk_ml: 90 },
    });
    expect(badType.status).toBe(400);
  });

  it("编辑留版本历史，快照保留旧值", async () => {
    const created = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      data: { milk_ml: 90 },
    });
    const id = created.data.record.id as string;

    const patchedOnce = await fetch(`${testServer.base}/api/records/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: { milk_ml: 120 }, changedBy: caregiverId }),
    }).then((r) => r.json());
    expect(patchedOnce.record.version).toBe(2);
    expect(patchedOnce.record.data.milk_ml).toBe(120);

    const patchedTwice = await fetch(`${testServer.base}/api/records/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: { milk_ml: 150 }, changedBy: caregiverId }),
    }).then((r) => r.json());
    expect(patchedTwice.record.version).toBe(3);
    expect(patchedTwice.record.data.milk_ml).toBe(150);

    const versions = await getJson(testServer.base, `/api/records/${id}/versions`);
    expect(versions.data.versions).toHaveLength(2);
    expect(versions.data.versions[0].snapshot.data.milk_ml).toBe(90);
    expect(versions.data.versions[1].snapshot.data.milk_ml).toBe(120);
    expect(versions.data.versions[0].changedByNickname).toBe("妈妈");
  });

  it("作废后不可再编辑，重复作废返回 409", async () => {
    const created = await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "diaper",
      data: { urine_amount: "中" },
    });
    const id = created.data.record.id as string;

    const voided = await postJson(testServer.base, `/api/records/${id}/void`, {});
    expect(voided.status).toBe(200);
    expect(voided.data.record.status).toBe("voided");
    expect(voided.data.record.version).toBe(2);

    const edited = await fetch(`${testServer.base}/api/records/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: { urine_amount: "多" } }),
    });
    expect(edited.status).toBe(409);

    const reVoid = await postJson(testServer.base, `/api/records/${id}/void`, {});
    expect(reVoid.status).toBe(409);
  });

  it("列表按类型/时间过滤，且按宝宝隔离", async () => {
    const otherHousehold = await postJson(testServer.base, "/api/households", {
      name: "另一家",
      nickname: "妈妈",
    });
    const otherBaby = await postJson(testServer.base, "/api/babies", {
      householdId: otherHousehold.data.household.id,
      name: "圆圆",
    });
    const otherBabyId = otherBaby.data.baby.id as string;

    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "temperature",
      data: { celsius: 36.8 },
    });
    await postJson(testServer.base, "/api/records", {
      babyId: otherBabyId,
      caregiverId: otherHousehold.data.caregiver.id,
      type: "feed",
      data: { milk_ml: 30 },
    });

    const feeds = await getJson(testServer.base, `/api/records?babyId=${babyId}&type=feed`);
    expect(feeds.status).toBe(200);
    expect(feeds.data.records.length).toBeGreaterThan(0);
    expect(feeds.data.records.every((r: { type: string }) => r.type === "feed")).toBe(true);
    expect(feeds.data.records.some((r: { babyId: string }) => r.babyId === otherBabyId)).toBe(
      false,
    );

    const other = await getJson(testServer.base, `/api/records?babyId=${otherBabyId}`);
    expect(other.data.records).toHaveLength(1);
    expect(other.data.records[0].babyId).toBe(otherBabyId);
  });

  it("列表支持 from/to 时间范围过滤", async () => {
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-15T08:00:00.000Z",
      data: { milk_ml: 90 },
    });
    await postJson(testServer.base, "/api/records", {
      babyId,
      caregiverId,
      type: "feed",
      occurredAt: "2026-08-16T08:00:00.000Z",
      data: { milk_ml: 120 },
    });

    const day = await getJson(
      testServer.base,
      `/api/records?babyId=${babyId}&from=2026-08-16T00:00:00.000Z&to=2026-08-16T23:59:59.999Z`,
    );
    expect(day.data.records).toHaveLength(1);
    expect(day.data.records[0].data.milk_ml).toBe(120);
  });
});
