import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { postJson } from "./helpers/http";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;
let dataDir: string;

beforeAll(async () => {
  ensureBuild();
  dataDir = makeTempDir();
  testServer = await spawnProdServer(dataDir);
});

afterAll(async () => {
  if (testServer) await stopServer(testServer.server);
});

describe("家庭与宝宝 API", () => {
  it("创建家庭返回邀请码与创建者照护者", async () => {
    const { status, data } = await postJson(testServer.base, "/api/households", {
      name: "团团家",
      nickname: "妈妈",
    });
    expect(status).toBe(200);
    expect(data.household.id).toBeTruthy();
    expect(data.household.name).toBe("团团家");
    expect(data.household.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(data.caregiver.id).toBeTruthy();
    expect(data.caregiver.nickname).toBe("妈妈");
  });

  it("用邀请码加入同一家庭（大小写不敏感）", async () => {
    const created = await postJson(testServer.base, "/api/households", {
      name: "家A",
      nickname: "妈妈",
    });
    const joined = await postJson(testServer.base, "/api/households/join", {
      code: String(created.data.household.inviteCode).toLowerCase(),
      nickname: "爸爸",
    });
    expect(joined.status).toBe(200);
    expect(joined.data.household.id).toBe(created.data.household.id);
    expect(joined.data.caregiver.nickname).toBe("爸爸");
  });

  it("无效邀请码返回 404", async () => {
    const { status } = await postJson(testServer.base, "/api/households/join", {
      code: "XXXXXX",
      nickname: "爷爷",
    });
    expect(status).toBe(404);
  });

  it("宝宝按家庭隔离", async () => {
    const a = await postJson(testServer.base, "/api/households", {
      name: "家A",
      nickname: "妈妈",
    });
    const b = await postJson(testServer.base, "/api/households", {
      name: "家B",
      nickname: "妈妈",
    });

    const babyA = await postJson(testServer.base, "/api/babies", {
      householdId: a.data.household.id,
      name: "团团",
    });
    expect(babyA.status).toBe(200);

    const listA = await fetch(
      `${testServer.base}/api/babies?householdId=${a.data.household.id}`,
    ).then((r) => r.json());
    const listB = await fetch(
      `${testServer.base}/api/babies?householdId=${b.data.household.id}`,
    ).then((r) => r.json());
    expect(listA.babies).toHaveLength(1);
    expect(listA.babies[0].name).toBe("团团");
    expect(listB.babies).toHaveLength(0);
  });

  it("缺少必填字段返回 400，未知家庭返回 404", async () => {
    const empty = await postJson(testServer.base, "/api/households", {
      name: "",
      nickname: "妈妈",
    });
    expect(empty.status).toBe(400);

    const unknown = await postJson(testServer.base, "/api/babies", {
      householdId: "no-such-household",
      name: "团团",
    });
    expect(unknown.status).toBe(404);
  });

  it("读取家庭设置返回默认值（奶粉/喝水 10ml，快捷备注空）", async () => {
    const created = await postJson(testServer.base, "/api/households", {
      name: "设置家",
      nickname: "妈妈",
    });
    const res = await fetch(
      `${testServer.base}/api/settings?householdId=${created.data.household.id}`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.settings.milkDefaultMl).toBe(10);
    expect(data.settings.waterDefaultMl).toBe(10);
    expect(data.settings.quickNotes).toEqual([]);
  });
});
