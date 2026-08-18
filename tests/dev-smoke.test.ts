import { spawn } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { getFreePort } from "./helpers/free-port";

let server: ReturnType<typeof spawn>;
let base = "";

beforeAll(async () => {
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn("vp", ["dev", "--port", String(port)], {
    cwd: process.cwd(),
    env: { ...process.env, CI: "1" },
    stdio: "pipe",
  });

  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // dev 服务尚未就绪，继续等待
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("dev 服务在限定时间内未就绪");
});

afterAll(async () => {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => {
    server.once("exit", resolve);
  });
  server.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
});

describe("dev 服务冒烟", () => {
  it("同一进程同时提供页面与 /api/health", async () => {
    const page = await fetch(`${base}/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<div id="app">');

    const health = await fetch(`${base}/api/health`);
    expect(health.status).toBe(200);
    const body = await health.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("feed-time");
  });
});
