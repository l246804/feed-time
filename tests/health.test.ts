import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { ensureBuild } from "./helpers/build";
import { makeTempDir, spawnProdServer, stopServer, type TestServer } from "./helpers/server";

let testServer: TestServer;

beforeAll(async () => {
  ensureBuild();
  testServer = await spawnProdServer(makeTempDir());
});

afterAll(async () => {
  if (testServer) await stopServer(testServer.server);
});

describe("生产服务冒烟", () => {
  it("/api/health 返回 ok", async () => {
    const res = await fetch(`${testServer.base}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("feed-time");
    expect(body.schemaVersion).toBe("0006-optional-feeding-defaults");
  });

  it("不再提供统计接口", async () => {
    const res = await fetch(`${testServer.base}/api/stats`);

    expect(res.status).toBe(404);
  });

  it("页面可用且 React 与 UnoCSS 资源已链接并生效", async () => {
    const res = await fetch(`${testServer.base}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<div id="app">');
    expect(html).toContain("/assets/uno.css");

    const cssRes = await fetch(`${testServer.base}/assets/uno.css`);
    expect(cssRes.status).toBe(200);
    const css = await cssRes.text();
    expect(css).toContain("i-lucide-baby");

    const appCssPath = /\/assets\/index-[A-Za-z0-9_-]+\.css/.exec(html)?.[0];
    expect(appCssPath).toBeTruthy();
    const appCss = await (await fetch(`${testServer.base}${appCssPath}`)).text();
    expect(appCss).toContain(".app-shell");
  });

  it("PWA 外壳：manifest 与图标可访问、无 Service Worker", async () => {
    const manifestRes = await fetch(`${testServer.base}/manifest.webmanifest`);
    expect(manifestRes.status).toBe(200);
    const manifest = (await manifestRes.json()) as {
      display: string;
      icons: { src: string }[];
    };
    expect(manifest.display).toBe("fullscreen");
    expect(manifest.icons.length).toBeGreaterThan(0);

    const iconRes = await fetch(`${testServer.base}/icons/icon-192.png`);
    expect(iconRes.status).toBe(200);
    expect(iconRes.headers.get("content-type")).toContain("image/png");

    const html = await (await fetch(`${testServer.base}/`)).text();
    expect(html).toContain('rel="manifest"');
    expect(html).not.toContain("serviceWorker");
  });

  it("未迁移界面的 UnoCSS 图标仍可与 MUI 外壳共存", async () => {
    const css = await (await fetch(`${testServer.base}/assets/uno.css`)).text();
    expect(css).toContain("i-lucide-log-out");
    expect(css).not.toContain("varlet");
  });
});
