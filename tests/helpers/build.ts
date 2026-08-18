import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const OUTPUT_ENTRY = ".output/server/index.mjs";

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
  return ["src", "routes", "utils", "vite.config.ts", "uno.config.ts"].some((p) => {
    if (!existsSync(p)) return false;
    const mtime = statSync(p).isDirectory() ? newestMtime(p) : statSync(p).mtimeMs;
    return mtime > outMtime;
  });
}

/** 确保生产产物是最新的（源码比产物新则重建）。 */
export function ensureBuild(): void {
  if (needsRebuild()) {
    execFileSync("pnpm", ["build"], { cwd: process.cwd(), stdio: "inherit" });
  }
}
