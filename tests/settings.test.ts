import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { getJson, postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let householdId: string;

async function patchJson(path: string, body: unknown) {
  const res = await fetch(`${testServer.base}${path}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}

async function putJson(path: string, body: unknown) {
  const res = await fetch(`${testServer.base}${path}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}

async function del(path: string) {
  const res = await fetch(`${testServer.base}${path}`, { method: "DELETE" });
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}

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

describe("配置 API", () => {
  it("护理字典首次读取时植入内置推荐值", async () => {
    const { status, data } = await getJson(
      testServer.base,
      `/api/dictionary?householdId=${householdId}`,
    );
    expect(status).toBe(200);
    expect(data.dictionary.amount.map((i: { label: string }) => i.label)).toEqual([
      "少",
      "中",
      "多",
      "超多",
    ]);
    expect(data.dictionary.shape.map((i: { label: string }) => i.label)).toEqual([
      "成形",
      "软",
      "稀",
      "水样",
    ]);
    expect(data.dictionary.color.map((i: { label: string }) => i.label)).toEqual([
      "黄",
      "绿",
      "棕",
      "深色",
      "其他",
    ]);
  });

  it("字典增删改与重复拦截", async () => {
    const added = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "amount",
      label: "很多",
    });
    expect(added.status).toBe(200);
    const itemId = added.data.item.id as string;

    const duplicate = await postJson(testServer.base, "/api/dictionary", {
      householdId,
      kind: "amount",
      label: "很多",
    });
    expect(duplicate.status).toBe(409);

    const patched = await patchJson(`/api/dictionary/${itemId}`, { label: "超超多" });
    expect(patched.status).toBe(200);

    const afterPatch = await getJson(testServer.base, `/api/dictionary?householdId=${householdId}`);
    expect(
      afterPatch.data.dictionary.amount.some((i: { label: string }) => i.label === "超超多"),
    ).toBe(true);

    const removed = await del(`/api/dictionary/${itemId}`);
    expect(removed.status).toBe(200);

    const afterDelete = await getJson(
      testServer.base,
      `/api/dictionary?householdId=${householdId}`,
    );
    expect(
      afterDelete.data.dictionary.amount.some((i: { label: string }) => i.label === "超超多"),
    ).toBe(false);
  });

  it("更新家庭设置（默认量 + 快捷备注去重）", async () => {
    const updated = await putJson("/api/settings", {
      householdId,
      milkDefaultMl: 20,
      waterDefaultMl: 15,
      quickNotes: ["AD 已吃", "拍嗝", "AD 已吃"],
    });
    expect(updated.status).toBe(200);
    expect(updated.data.settings.milkDefaultMl).toBe(20);
    expect(updated.data.settings.waterDefaultMl).toBe(15);
    expect(updated.data.settings.quickNotes).toEqual(["AD 已吃", "拍嗝"]);

    const fetched = await getJson(testServer.base, `/api/settings?householdId=${householdId}`);
    expect(fetched.data.settings.milkDefaultMl).toBe(20);
    expect(fetched.data.settings.quickNotes).toEqual(["AD 已吃", "拍嗝"]);
  });

  it("设置校验：负数与非法快捷备注返回 400", async () => {
    const negative = await putJson("/api/settings", { householdId, milkDefaultMl: -5 });
    expect(negative.status).toBe(400);

    const badNotes = await putJson("/api/settings", { householdId, quickNotes: [1] });
    expect(badNotes.status).toBe(400);
  });

  it("用户删光字典后不再自动重新植入", async () => {
    const household = await postJson(testServer.base, "/api/households", {
      name: "删光家",
      nickname: "妈妈",
    });
    const otherHouseholdId = household.data.household.id as string;

    const first = await getJson(testServer.base, `/api/dictionary?householdId=${otherHouseholdId}`);
    for (const kind of ["amount", "shape", "color"]) {
      for (const item of first.data.dictionary[kind]) {
        await del(`/api/dictionary/${item.id}`);
      }
    }

    const after = await getJson(testServer.base, `/api/dictionary?householdId=${otherHouseholdId}`);
    expect(after.data.dictionary.amount).toHaveLength(0);
    expect(after.data.dictionary.shape).toHaveLength(0);
    expect(after.data.dictionary.color).toHaveLength(0);
  });
});
