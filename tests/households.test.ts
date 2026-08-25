import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson, sendJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("家庭、宝宝与服务端配置", () => {
  it("创建家庭时只建立家庭会话，记录类型目录保持为空", async () => {
    const created = await postJson(testServer.base, "/api/households", {
      name: "团团家",
      nickname: "妈妈",
    });
    const config = await getJson(
      testServer.base,
      `/api/config?householdId=${created.data.household.id}`,
    );
    const catalog = await getJson(
      testServer.base,
      `/api/record-types?householdId=${created.data.household.id}`,
    );

    expect(created.status).toBe(200);
    expect(created.data.household.inviteCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(created.data.caregiver.nickname).toBe("妈妈");
    expect(created.data.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.data.config).toBeUndefined();
    expect(config.data.config).toEqual({
      householdId: created.data.household.id,
      groupWindowMinutes: 5,
    });
    expect(catalog.data.recordTypes).toEqual([]);
    expect(
      (await getJson(testServer.base, `/api/dictionary?householdId=${created.data.household.id}`))
        .status,
    ).toBe(404);
  });

  it("宝宝只属于自己的家庭，加入家庭后可以获得照护者身份", async () => {
    const first = await postJson(testServer.base, "/api/households", {
      name: "甲家庭",
      nickname: "甲",
    });
    const second = await postJson(testServer.base, "/api/households", {
      name: "乙家庭",
      nickname: "乙",
    });
    const baby = await postJson(testServer.base, "/api/babies", {
      householdId: first.data.household.id,
      name: "宝宝甲",
    });
    const firstBabies = await getJson(
      testServer.base,
      `/api/babies?householdId=${first.data.household.id}`,
    );
    const secondBabies = await getJson(
      testServer.base,
      `/api/babies?householdId=${second.data.household.id}`,
    );
    const crossHousehold = await fetch(
      `${testServer.base}/api/babies?householdId=${first.data.household.id}`,
      { headers: { authorization: `Bearer ${second.data.sessionToken}` } },
    );
    const joined = await postJson(testServer.base, "/api/households/join", {
      code: first.data.household.inviteCode,
      nickname: "爸爸",
    });

    expect(baby.status).toBe(200);
    expect(firstBabies.data.babies.map((item: { id: string }) => item.id)).toContain(
      baby.data.baby.id,
    );
    expect(secondBabies.data.babies).toHaveLength(0);
    expect(crossHousehold.status).toBe(403);
    expect(joined.status).toBe(200);
    expect(joined.data.household.id).toBe(first.data.household.id);
    expect(joined.data.caregiver.nickname).toBe("爸爸");
    expect(joined.data.config).toBeUndefined();
  });

  it("删除宝宝会级联删除记录，并且不能删除最后一个宝宝", async () => {
    const household = await postJson(testServer.base, "/api/households", {
      name: "删除测试家",
      nickname: "妈妈",
    });
    const householdId = household.data.household.id as string;
    const first = await postJson(testServer.base, "/api/babies", {
      householdId,
      name: "宝宝甲",
    });
    const second = await postJson(testServer.base, "/api/babies", {
      householdId,
      name: "宝宝乙",
    });
    const type = await postJson(testServer.base, "/api/record-types", {
      householdId,
      name: "喂养",
      fields: [],
    });
    const record = await postJson(testServer.base, "/api/records", {
      householdId,
      babyId: first.data.baby.id,
      type: type.data.recordType.typeKey,
      recordTime: "2026-08-25T08:00:00.000Z",
      fieldValues: {},
    });
    const revised = await sendJson(
      testServer.base,
      `/api/records/${record.data.record.id}`,
      { householdId, expectedVersion: 1, fieldValues: {} },
      "PATCH",
    );
    const historyBeforeDelete = await getJson(
      testServer.base,
      `/api/records/${record.data.record.id}/versions?householdId=${householdId}`,
    );

    const deleted = await sendJson(
      testServer.base,
      `/api/babies/${first.data.baby.id}?householdId=${householdId}`,
      undefined,
      "DELETE",
    );
    const remaining = await getJson(testServer.base, `/api/babies?householdId=${householdId}`);
    const deletedRecords = await getJson(
      testServer.base,
      `/api/records?householdId=${householdId}&babyId=${first.data.baby.id}`,
    );
    const deletedHistory = await getJson(
      testServer.base,
      `/api/records/${record.data.record.id}/versions?householdId=${householdId}`,
    );
    const deleteLast = await sendJson(
      testServer.base,
      `/api/babies/${second.data.baby.id}?householdId=${householdId}`,
      undefined,
      "DELETE",
    );

    expect(deleted.status).toBe(200);
    expect(revised.status).toBe(200);
    expect(historyBeforeDelete.data.versions).toHaveLength(1);
    expect(remaining.data.babies).toEqual([
      expect.objectContaining({ id: second.data.baby.id, name: "宝宝乙" }),
    ]);
    expect(deletedRecords.data.records).toEqual([]);
    expect(deletedHistory.status).toBe(404);
    expect(deleteLast.status).toBe(409);
    expect(deleteLast.data.message).toBe("至少保留一个宝宝，无法删除");
  });

  it("不存在的家庭不能读取或创建配置", async () => {
    const response = await fetch(`${testServer.base}/api/config?householdId=missing`);
    expect(response.status).toBe(401);
  });

  it("邀请码连续失败后会暂时限流", async () => {
    const headers = { "content-type": "application/json", "x-forwarded-for": "203.0.113.42" };
    const responses: Response[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      responses.push(
        await fetch(`${testServer.base}/api/households/join`, {
          method: "POST",
          headers,
          body: JSON.stringify({ code: "INVALID", nickname: "访客" }),
        }),
      );
    }
    expect(responses.slice(0, 10).every((response) => response.status === 404)).toBe(true);
    expect(responses[10].status).toBe(429);
  });
});
