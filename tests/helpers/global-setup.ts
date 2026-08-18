import { ensureBuild } from "./build";

/**
 * 测试 worker 启动前统一构建一次生产产物。
 * 各测试文件的 ensureBuild() 因此无需重建，避免并发执行 `pnpm build`
 * 写同一 .output 目录造成竞争。
 */
export default function globalSetup(): void {
  ensureBuild();
}
