import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getFreePort } from "./free-port";

export interface TestServer {
  server: ChildProcess;
  base: string;
}

export async function waitForReady(base: string, path = "/api/health"): Promise<void> {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${base}${path}`);
      if (res.ok) return;
    } catch {
      // 服务尚未就绪，继续等待
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("服务在限定时间内未就绪");
}

export async function stopServer(server: ChildProcess): Promise<void> {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => {
    server.once("exit", resolve);
  });
  server.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
}

/** 以指定工作目录（默认仓库根）启动生产产物，返回服务地址。 */
export async function spawnProdServer(cwd?: string): Promise<TestServer> {
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn("node", [join(process.cwd(), ".output/server/index.mjs")], {
    cwd: cwd ?? process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: "pipe",
  });
  await waitForReady(base);
  return { server, base };
}

/** 创建独立临时目录，用于隔离测试数据（SQLite 会落在该目录下）。 */
export function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "feedtime-test-"));
}
