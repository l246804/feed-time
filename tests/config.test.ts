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
  if (testServer) await stopServer(testServer.server);
});

describe("家庭配置", () => {
  it("只维护时间线聚合窗口，类型目录与字段选项独立为空", async () => {
    const initial = await getJson(testServer.base, `/api/config?householdId=${householdId}`);
    expect(initial.data.config).toEqual({ householdId, groupWindowMinutes: 5 });
    const updated = await sendJson(
      testServer.base,
      "/api/config",
      { householdId, groupWindowMinutes: 8 },
      "PUT",
    );
    expect(updated.status).toBe(200);
    expect(updated.data.config.groupWindowMinutes).toBe(8);
    const catalog = await getJson(testServer.base, `/api/record-types?householdId=${householdId}`);
    expect(catalog.data.recordTypes).toEqual([]);
    const removedDictionary = await getJson(
      testServer.base,
      `/api/dictionary?householdId=${householdId}`,
    );
    expect(removedDictionary.status).toBe(404);
  });
});
