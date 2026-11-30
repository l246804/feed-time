import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let base = "";
let householdId = "";
let typeKey = "";

interface Cursor {
  recordTime: string;
  id: string;
}

const TIMES = [
  "2026-08-24T05:00:00.000Z",
  "2026-08-24T06:00:00.000Z",
  "2026-08-24T07:00:00.000Z",
  "2026-08-24T08:00:00.000Z",
  "2026-08-24T09:00:00.000Z",
];

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
  base = testServer.base;
  const household = await postJson(base, "/api/households", {
    name: "分页测试家",
    nickname: "妈妈",
  });
  householdId = household.data.household.id;
  const type = await postJson(base, "/api/record-types", {
    householdId,
    name: "奶量",
    fields: [],
  });
  typeKey = type.data.recordType.typeKey;
});

afterAll(async () => {
  await stopServer(testServer.server);
});

async function createBaby(name: string): Promise<string> {
  const baby = await postJson(base, "/api/babies", { householdId, name });
  return baby.data.baby.id;
}

async function createRecord(
  babyId: string,
  recordTime: string,
): Promise<{ id: string; recordTime: string }> {
  const record = await postJson(base, "/api/records", {
    householdId,
    babyId,
    type: typeKey,
    recordTime,
    fieldValues: {},
  });
  expect(record.status).toBe(200);
  return record.data.record;
}

function lastCursor(records: Array<{ id: string; recordTime: string }>): Cursor {
  const last = records[records.length - 1];
  return { recordTime: last.recordTime, id: last.id };
}

function recordsPath(babyId: string, params: Record<string, string>): string {
  const search = new URLSearchParams({ householdId, babyId, ...params });
  return `/api/records?${search.toString()}`;
}

function cursorQuery(cursor: Cursor): Record<string, string> {
  return { beforeTime: cursor.recordTime, beforeId: cursor.id };
}

describe("记录键集游标分页 API", () => {
  it("用 beforeTime/beforeId 翻页，多页合起来与不分页结果一致", async () => {
    const babyId = await createBaby("翻页宝宝");
    for (const index of [2, 0, 4, 1, 3]) {
      await createRecord(babyId, TIMES[index]);
    }

    const first = await getJson(base, recordsPath(babyId, { limit: "2" }));
    expect(first.status).toBe(200);
    expect(first.data.records.map((record: { recordTime: string }) => record.recordTime)).toEqual([
      TIMES[4],
      TIMES[3],
    ]);
    expect(first.data.hasMore).toBe(true);

    const second = await getJson(
      base,
      recordsPath(babyId, { limit: "2", ...cursorQuery(lastCursor(first.data.records)) }),
    );
    expect(second.data.records).toHaveLength(2);
    expect(second.data.records[0].recordTime).toBe(TIMES[2]);
    expect(second.data.hasMore).toBe(true);

    const third = await getJson(
      base,
      recordsPath(babyId, { limit: "2", ...cursorQuery(lastCursor(second.data.records)) }),
    );
    expect(third.data.records).toHaveLength(1);
    expect(third.data.records[0].recordTime).toBe(TIMES[0]);
    expect(third.data.hasMore).toBe(false);

    const full = await getJson(base, recordsPath(babyId, {}));
    const pagedIds = [...first.data.records, ...second.data.records, ...third.data.records].map(
      (record: { id: string }) => record.id,
    );
    expect(pagedIds).toHaveLength(5);
    expect(new Set(pagedIds).size).toBe(5);
    expect(pagedIds).toEqual(full.data.records.map((record: { id: string }) => record.id));
  });

  it("includeVoided=false 时跳过作废记录并保持 hasMore 正确", async () => {
    const babyId = await createBaby("作废宝宝");
    const created = [];
    for (const time of TIMES) {
      created.push(await createRecord(babyId, time));
    }
    const voidedId = created[2].id;
    const voided = await postJson(base, `/api/records/${voidedId}/void`, {
      householdId,
      status: "voided",
      expectedVersion: 1,
    });
    expect(voided.status).toBe(200);

    const first = await getJson(base, recordsPath(babyId, { limit: "2", includeVoided: "false" }));
    expect(first.data.records).toHaveLength(2);
    expect(first.data.hasMore).toBe(true);
    const second = await getJson(
      base,
      recordsPath(babyId, {
        limit: "2",
        includeVoided: "false",
        ...cursorQuery(lastCursor(first.data.records)),
      }),
    );
    expect(second.data.records).toHaveLength(2);
    expect(second.data.hasMore).toBe(false);

    const activeIds = [...first.data.records, ...second.data.records].map(
      (record: { id: string }) => record.id,
    );
    expect(activeIds).toHaveLength(4);
    expect(activeIds).not.toContain(voidedId);

    const withVoided = await getJson(base, recordsPath(babyId, {}));
    expect(withVoided.data.records).toHaveLength(5);
    expect(withVoided.data.records.map((record: { id: string }) => record.id)).toContain(voidedId);
  });

  it("非法 limit 与半个游标返回 400", async () => {
    const babyId = await createBaby("参数宝宝");
    await createRecord(babyId, TIMES[0]);

    for (const limit of ["0", "201", "abc"]) {
      const response = await getJson(base, recordsPath(babyId, { limit }));
      expect(response.status).toBe(400);
    }
    const onlyTime = await getJson(base, recordsPath(babyId, { beforeTime: TIMES[0] }));
    expect(onlyTime.status).toBe(400);
    const onlyId = await getJson(base, recordsPath(babyId, { beforeId: "some-id" }));
    expect(onlyId.status).toBe(400);
  });

  it("GET /api/records/:id 返回单条记录，跨家庭不可读", async () => {
    const babyId = await createBaby("单条宝宝");
    const created = await createRecord(babyId, TIMES[3]);

    const single = await getJson(base, `/api/records/${created.id}?householdId=${householdId}`);
    expect(single.status).toBe(200);
    expect(single.data.record).toMatchObject({ id: created.id, recordTime: TIMES[3] });

    const otherHousehold = await postJson(base, "/api/households", {
      name: "别人家",
      nickname: "爸爸",
    });
    const otherHouseholdId = otherHousehold.data.household.id;
    const denied = await getJson(
      base,
      `/api/records/${created.id}?householdId=${otherHouseholdId}`,
    );
    expect([403, 404]).toContain(denied.status);
  });
});
