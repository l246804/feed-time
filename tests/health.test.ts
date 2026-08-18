import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { getFreePort } from "./helpers/free-port";

const OUTPUT_ENTRY = ".output/server/index.mjs";

let server: ReturnType<typeof spawn>;
let base = "";

function newestMtime(dir: string): number {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    const mtime = entry.isDirectory() ? newestMtime(full) : statSync(full).mtimeMs;
    if (mtime > newest) newest = mtime;
  }
  return newest;
}

function needsRebuild(): boolean {
  if (!existsSync(OUTPUT_ENTRY)) return true;
  const outMtime = statSync(OUTPUT_ENTRY).mtimeMs;
  return ["src", "routes", "vite.config.ts", "uno.config.ts"].some((p) => {
    if (!existsSync(p)) return false;
    const mtime = statSync(p).isDirectory() ? newestMtime(p) : statSync(p).mtimeMs;
    return mtime > outMtime;
  });
}

beforeAll(async () => {
  if (needsRebuild()) {
    execFileSync("pnpm", ["build"], { cwd: process.cwd(), stdio: "inherit" });
  }
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn("node", [".output/server/index.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: "pipe",
  });

  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // 服务尚未就绪，继续等待
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("服务在限定时间内未就绪");
});

afterAll(async () => {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => {
    server.once("exit", resolve);
  });
  server.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
});

describe("生产服务冒烟", () => {
  it("/api/health 返回 ok", async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("feed-time");
  });

  it("页面可用且 UnoCSS 样式表已链接并生效", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<div id="app">');
    expect(html).toContain("/assets/uno.css");

    const cssRes = await fetch(`${base}/assets/uno.css`);
    expect(cssRes.status).toBe(200);
    const css = await cssRes.text();
    expect(css).toContain("min-h-screen");
    expect(css).toContain("i-local-bottle");
  });
});
