import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer();
});

afterAll(async () => {
  await stopServer(testServer.server);
});

describe("生产服务冒烟", () => {
  it("/api/health 返回 ok", async () => {
    const res = await fetch(`${testServer.base}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("feed-time");
  });

  it("页面可用且 UnoCSS 样式表已链接并生效", async () => {
    const res = await fetch(`${testServer.base}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<div id="app">');
    expect(html).toContain("/assets/uno.css");

    const cssRes = await fetch(`${testServer.base}/assets/uno.css`);
    expect(cssRes.status).toBe(200);
    const css = await cssRes.text();
    expect(css).toContain("min-h-screen");
    expect(css).toContain("i-local-bottle");
  });
});
