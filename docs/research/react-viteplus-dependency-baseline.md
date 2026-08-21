# React 与 Vite+ 的官方集成和依赖基线

> 研究问题：研究 React 与 Vite+ 的官方集成和依赖基线。
>
> 截止时间：2026-08-21（Asia/Shanghai）。
>
> 资料范围：仅使用 Vite+、Vite、React、Vitest 及其官方仓库/文档的一手资料。版本号分为“官方参考模板当前声明”和“本仓库已安装的 Vite+ 版本”，不能把可变的 `main` 分支版本当作永久锁定值。

## 结论摘要

1. React 的官方 Vite 集成点是 `@vitejs/plugin-react`。Vite+ 沿用标准 Vite 配置和插件 API，没有另一套 React 适配器；在 Vite+ 配置中把 `defineConfig` 从 `vite` 改为 `vite-plus`，保留 `plugins: [react()]` 即可。这是根据 Vite+“使用标准 Vite 配置”、Vite 官方 React 插件说明及 Vite+ 明确支持 React 框架生态得出的集成结论。[Vite+ 配置](https://viteplus.dev/config/)、[Vite 官方插件列表](https://vite.dev/plugins/)、[Vite+ Why Vite+](https://viteplus.dev/guide/why)
2. Vite+ 的单一配置入口是 `vite.config.ts`：标准的 `plugins`、`server`、`build`、`preview` 保持在顶层，Vite+ 的 `lint`、`fmt`、`check`、`test`、`staged` 等能力也放在同一文件。`vp dev`、`vp build`、`vp preview` 使用 Vite 配置，`vp test` 使用其中的 `test` 块。[Vite+ 配置参考](https://viteplus.dev/config/)、[Vite+ Build Config](https://viteplus.dev/config/build)、[Vite+ Test Config](https://viteplus.dev/config/test)
3. 对普通 Node 模式测试，Vite+ `0.2.9` 已提供 Vitest；迁移后应把测试导入改为 `vite-plus/test`，并按 Vite+ 当前捆绑版本锁定 `vitest` override，避免出现两份 Vitest 内部状态。浏览器模式的 Playwright/WebdriverIO provider 仍是按需依赖。[Vite+ Migration Rules](https://viteplus.dev/guide/migrate-rules)、[Vite+ Migrate](https://viteplus.dev/guide/migrate)
4. 本仓库目前是 Vue 应用，不是 React 应用；本研究只写文档，未添加 React 依赖，也未修改配置、锁文件、应用代码或 issue。当前 Vite+ 依赖基线和测试导入已作为对照记录，见[仓库现状](#仓库现状只读审计)。

## 仓库现状（只读审计）

- [package.json](../../package.json) 当前运行时依赖是 `vue`、`vue-router` 等，开发依赖包含 `@vitejs/plugin-vue`、`vite-plus`、`vite` catalog 别名和 `vitest`；没有 React 依赖。
- [vite.config.ts](../../vite.config.ts) 已从 `vite-plus` 导入 `defineConfig`，同时使用标准 Vite 插件和 Vite+ 的 `test`、`lint`、`fmt`、`staged` 配置。
- [pnpm-workspace.yaml](../../pnpm-workspace.yaml) 将 `vite` catalog 指向 `npm:@voidzero-dev/vite-plus-core@0.2.9`，并将 `vite` override 指向该 catalog；[package.json](../../package.json) 通过 `devEngines.packageManager` 声明 pnpm `11.22.0`。
- 本地只读命令 `vp toolchain --json` 报告：`vite-plus 0.2.9`、Vite `8.2.1`、Rolldown `1.2.3`、Vitest `4.1.10`、Oxfmt `0.62.0`、Oxlint `1.77.0`、tsdown `0.22.14`。Vite+ `0.2.9` 的官方 package metadata 也声明了 Vite/Rolldown/tsdown 的捆绑版本；[Vite+ CLI package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/cli/package.json)、[Vite+ core package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/core/package.json)
- 仓库没有 `.node-version`、`.nvmrc`、`engines.node` 或 `devEngines.runtime`。因此不要把当前 shell 的 Node 版本当作项目契约；若要固定运行时，应另行选择 Vite+ 支持的声明方式。Vite+ 的解析优先级是 `.node-version`、`devEngines.runtime`、`engines.node`、`.nvmrc`。[Vite+ Environment](https://viteplus.dev/guide/env)

## 官方集成方式

### 创建或迁移

Vite+ 文档给出的 React 脚手架转发方式是：

```bash
vp create vite -- --template react-ts
```

这会把参数传给 Vite 的 `create-vite` 模板。当前官方 `template-react-ts` 的依赖和配置是 React + React DOM、`@vitejs/plugin-react`、TypeScript，以及 `plugins: [react()]`；其入口用 `createRoot` 挂载到 `index.html` 的 `#root` 节点。[Vite+ Creating a Project](https://viteplus.dev/guide/create)、[官方 React TS 模板 package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)、[官方模板 vite.config.ts](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/vite.config.ts)、[官方模板 main.tsx](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/src/main.tsx)

需要注意：上述命令是 Vite+ 文档认可的模板入口；模板自身的原始配置仍从 `vite` 导入 `defineConfig`。若目标是完整 Vite+ 工作流，应再按 Vite+ 迁移规则完成 `vite-plus` 安装、配置入口改写、依赖重排和验证，而不是只把 React 模板当成已经迁移的 Vite+ 项目。现有项目的正式迁移入口是 `vp migrate`；官方要求迁移前先达到 Vite 8+、Vitest 4.1+，迁移后运行 `vp install`、`vp check`、`vp test`、`vp build`。[Vite+ Migrate](https://viteplus.dev/guide/migrate)

### 最小配置形状

标准 React + Vite+ 的配置形状如下；`test` 的具体 include、环境和 setup 依据项目测试实际情况调整：

```ts
import { defineConfig } from "vite-plus";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  // Vite+ / Vitest 配置共用一个文件
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
```

`@vitejs/plugin-react` 是 Vite 官方 React 插件，默认覆盖 `.js`、`.jsx`、`.ts`、`.tsx`，提供 React Fast Refresh 和 automatic JSX runtime；Vite+ 只改变配置入口和命令，不改变这个 React 插件的职责。[`@vitejs/plugin-react` README](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/README.md)

Vite+ 推荐把测试配置放在 `vite.config.ts` 的 `test` 块，不推荐再建 `vitest.config.ts`。`vp test` 默认是一次性运行；需要监听时使用 `vp test watch`。测试代码从 `vite-plus/test` 导入 `describe`、`it`、`expect` 等。[Vite+ Test](https://viteplus.dev/guide/test)、[Vite+ Test Config](https://viteplus.dev/config/test)

### 构建与静态检查

- `vp dev` 启动标准 Vite 开发服务器；`vp build` 使用标准 Vite production build；Vite+ 当前 core package 捆绑 Vite 8 和 Rolldown。Vite 的 `plugins`、别名、`server`、`build`、`preview` 等配置继续有效。[Vite+ Dev](https://viteplus.dev/guide/dev)、[Vite+ Build](https://viteplus.dev/guide/build)、[Vite+ Build Config](https://viteplus.dev/config/build)
- Vite 只做 TypeScript/JSX 转译，不做类型检查。官方 React TS 模板保留 `tsc -b && vite build`；在 Vite+ 项目中可以保留等价的 `tsc --noEmit`/构建前类型检查，或启用 `lint.options.typeAware` 与 `typeCheck`，让 `vp check` 承担静态类型检查。[Vite Features：TypeScript](https://vite.dev/guide/features.html#typescript)、[官方 React TS 模板 package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)、[Vite+ Check](https://viteplus.dev/guide/check)
- TypeScript React 模板使用 `jsx: "react-jsx"`、bundler module resolution，并安装 `@types/react` 和 `@types/react-dom`。React 官方文档也把这两个类型包列为完整 React Web 类型支持的依赖。[官方模板 tsconfig.app.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/tsconfig.app.json)、[React Using TypeScript](https://react.dev/learn/typescript)

## 依赖基线与动作含义

以下是“目标 React + Vite+ 项目”的基线，不是对当前 Vue 项目的直接改动。

| 角色                  | 官方参考基线（截至本次调查）                                                                                          | 依赖动作与边界                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React 运行时          | `react`、`react-dom`；官方 `react-ts` 模板当前声明 `^19.2.8` 两者同线                                                 | 加入 `dependencies`，保持 `react`/`react-dom` 同一兼容线；React 官方本地集成示例也是安装这两个包。[官方模板 package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)、[React Add React to an Existing Project](https://react.dev/learn/add-react-to-an-existing-project)                                                                                                                                                                                                                  |
| React TypeScript 类型 | `@types/react`、`@types/react-dom`；官方模板当前声明 `^19.2.18`、`^19.2.4`                                            | 使用 TSX 时加入 `devDependencies`；它们不是浏览器运行时依赖。[React Using TypeScript](https://react.dev/learn/typescript)、[官方模板 package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)                                                                                                                                                                                                                                                                                             |
| React Vite 插件       | `@vitejs/plugin-react`；官方模板当前声明 `^6.0.5`                                                                     | 加入 `devDependencies`，配置为 `plugins: [react()]`。插件官方 metadata 的 peer 是 Vite `^8.0.0`；本基线选择它，不同时加入 `@vitejs/plugin-react-swc`。[`@vitejs/plugin-react` package.json](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/package.json)、[Vite Plugins](https://vite.dev/plugins/)                                                                                                                                                                                                             |
| Vite+ CLI/toolchain   | 本仓库当前为 `vite-plus 0.2.9`；官方 package 的 Node engine 为 `^20.19.0 \|\| ^22.18.0 \|\| >=24.11.0`                | 加入 `devDependencies`。它提供 `vp`、Vite+ 配置入口、Vitest re-export、Oxlint/Oxfmt 等；不要另外安装一套与其不匹配的工具链版本。[Vite+ CLI package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/cli/package.json)、[Vite+ Why Vite+](https://viteplus.dev/guide/why)                                                                                                                                                                                                                                                 |
| `vite` 兼容边         | Vite+ `0.2.9` core 捆绑 Vite `8.2.1`；Vite+ 迁移规则要求把名为 `vite` 的解析指向同版本 `@voidzero-dev/vite-plus-core` | 保留/建立 package-manager 的 `vite` alias 和必要的直接 dev edge，用于插件与 Vitest 的 peer resolution；不要把它换成独立的上游 Vite 版本。pnpm 的 override 本身不会创建依赖边。[Vite+ core package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/core/package.json)、[Vite+ Migration Rules：Vite and Overrides](https://viteplus.dev/guide/migrate-rules#vite-and-overrides)                                                                                                                                          |
| Node 模式 Vitest      | Vite+ `0.2.9` 使用 Vitest `4.1.10`                                                                                    | 普通 Node 模式下，确认导入已改为 `vite-plus/test` 后可移除独立 `vitest` 直接依赖；同时按 `vp toolchain vitest` 的结果维护精确 `vitest` override，避免多份 runner。若某个 peer、浏览器 provider、`vitest/package.json` 或配置仍直接需要 upstream `vitest`，则保留同版本直接依赖。[Vite+ Migrate](https://viteplus.dev/guide/migrate)、[Vite+ Migration Rules：When Vitest Is Directly Required](https://viteplus.dev/guide/migrate-rules#when-vitest-is-directly-required)、[Vite+ Upgrade](https://viteplus.dev/guide/upgrade#updating-the-vitest-pin) |
| DOM 测试环境          | Vitest 默认 `node`；`jsdom`/`happy-dom` 需要各自的包                                                                  | React 组件若在 Node 中访问 `window`/`document`，按测试范围选择 `environment: 'jsdom'` 并加入 `jsdom`；不是所有测试都应默认切换 DOM 环境。[Vitest Test Environment](https://vitest.dev/guide/environment)                                                                                                                                                                                                                                                                                                                                               |
| Vitest 浏览器模式     | Vite+ 提供 base browser runtime 与 preview；Playwright/WebdriverIO provider 按需                                      | 只有启用浏览器模式时才加入/保留对应 provider 及其 `playwright`/`webdriverio` peer，并锁定到捆绑 Vitest 版本；无浏览器测试时不要引入这些重量级依赖。[Vite+ Migrate](https://viteplus.dev/guide/migrate#vitest)、[Vitest Browser Mode](https://vitest.dev/guide/browser/)                                                                                                                                                                                                                                                                                |
| TypeScript            | 官方 React TS 模板当前声明 `typescript ~6.0.2`                                                                        | 加入 `devDependencies`；Vite 构建不替代类型检查，保留 `tsc` 或用 `vp check` 的 type-aware/typeCheck 路径。[官方模板 package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)、[Vite+ Check](https://viteplus.dev/guide/check)                                                                                                                                                                                                                                                             |

### 当前仓库的直接对照

- 当前已存在的 `vite-plus` 和 `vite` alias 与官方 Vite+ 方向一致；不应在本票据中改写它们。
- 当前 `vitest` 是 `^4.1.10` 直接依赖，但 [pnpm-workspace.yaml](../../pnpm-workspace.yaml) 没有对应的精确 `vitest` override。仓库测试已经使用 `vite-plus/test`，因此若未来做 Vite+ 依赖收敛，可把“确认所有 upstream import/peer 需求后移除直接 `vitest`，并补齐官方要求的精确 pin”作为单独变更；本研究不执行该变更。[Vite+ Migration Rules](https://viteplus.dev/guide/migrate-rules)
- 当前 `@vitejs/plugin-vue`、Vue 运行时和 Vue 相关插件属于现有应用的运行链。只有完成应用代码、入口和 Vite 插件迁移后，才可评估移除；React 基线本身不授权删除这些依赖。

## 运行时要求

### Node.js 有效交集

| 来源                                          | Node 要求                                                                                                                                                                                                                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vite 8 package metadata                       | `^20.19.0 \|\| >=22.12.0`。[Vite package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/vite/package.json)                                                                                                                                                       |
| `@vitejs/plugin-react` 当前 official metadata | `^20.19.0 \|\| >=22.12.0`。[plugin-react package.json](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/package.json)                                                                                                                          |
| Vite+ `0.2.9` CLI/core                        | `^20.19.0 \|\| ^22.18.0 \|\| >=24.11.0`。[Vite+ CLI package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/cli/package.json)、[Vite+ core package.json](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/core/package.json) |

因此，若采用本仓库当前的 Vite+ `0.2.9`，有效工具链基线取上述交集：Node `^20.19.0`，或 `^22.18.0`，或 `>=24.11.0`。这是版本交集推导，不是 React 自身的最低 Node 要求；升级 Vite+ 后必须重新读取其 package metadata 和 `vp toolchain`。

Vite 官方文档还要求 Vite 8 的 Node `20.19+` 或 `22.12+`，开发时假定现代浏览器，生产构建默认面向 Baseline Widely Available 浏览器；若产品需要更老浏览器，应另行评估 `build.target` 或官方 legacy 插件。[Vite Getting Started](https://vite.dev/guide/)、[Vite Plugins](https://vite.dev/plugins/)

### 包管理器与运行时选择

Vite+ 的 `vp install`、`vp add`、`vp remove`、`vp update` 会委托当前 workspace 的 pnpm、npm、Yarn 或 Bun；选择顺序优先读取 `packageManager`、`devEngines.packageManager`，再看 workspace/lockfile。当前仓库通过 `devEngines.packageManager` 固定 pnpm，因此未来依赖动作应使用 `vp add`/`vp remove`，并在变更后审阅 manifest 和 lockfile。[Vite+ Installing Dependencies](https://viteplus.dev/guide/install)

## 升级、添加和移除的安全顺序

1. **新增 React 基线**：在计划中的 React 应用包中加入 `react`、`react-dom`；TSX 再加入 `@types/react`、`@types/react-dom`、`typescript`；Vite+ 配置层加入 `@vitejs/plugin-react`。不要因为 Vite+ 已存在就重复加入旧版 `vite`/`vitest` 工具链。
2. **采用 Vite+**：先确认 Vite 8+、Vitest 4.1+，再运行 `vp migrate` 或按官方手册手动迁移。迁移会改依赖、配置、脚本、导入和 lockfile；本次研究没有运行它。[Vite+ Migrate](https://viteplus.dev/guide/migrate)
3. **清理导入后再移除**：确认配置文件只从 `vite-plus` 获取 Vite+ API，普通测试从 `vite-plus/test` 获取测试 API，然后才移除不再需要的直接 `vitest`、`@vitest/browser`、`@vitest/browser-preview` 或旧的 Vite+ test package。不要移除 peer resolution 所需的 `vite` alias。[Vite+ Migration Rules](https://viteplus.dev/guide/migrate-rules)
4. **特殊测试依赖按需保留**：DOM 测试保留 `jsdom`/`happy-dom`；浏览器测试保留对应 provider 和框架；有非可选 Vitest peer 或仍保留 upstream module identity 的工具时，直接 `vitest` 不能盲删。[Vitest Test Environment](https://vitest.dev/guide/environment)、[Vite+ Migration Rules](https://viteplus.dev/guide/migrate-rules#when-vitest-is-directly-required)
5. **升级 Vite+**：用 `vp migrate` 更新本地 `vite-plus`、`vite` core alias 和 `vitest` pin；用 `vp toolchain vitest` 读取新的精确 Vitest 版本。不要只升级 `vite-plus` 而留下旧 Vitest pin，否则可能出现两套 mocks、`expect` 和 runner state。[Vite+ Upgrading Vite+](https://viteplus.dev/guide/upgrade)
6. **升级 React 插件时检查额外编译器**：标准 `@vitejs/plugin-react` 基线不需要 Babel/React Compiler 依赖；若需要 Babel Compiler，按插件官方说明显式加入 `@rolldown/plugin-babel`、`@babel/core`、`babel-plugin-react-compiler`（TS/Babel 7 还可能需要 `@types/babel__core`），并单独验证构建。[`@vitejs/plugin-react` README：React Compiler](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/README.md#react-compiler)
7. **每次变更后的验证**：`vp install`、`vp check`、`vp test`、`vp build`；同时检查 `vp toolchain`、`vp env current` 和 `vp why vite`/`vp why vitest`，确认没有工具链分裂。该顺序来自 Vite+ 的迁移与升级文档。[Vite+ Migrate](https://viteplus.dev/guide/migrate)、[Vite+ Upgrading Vite+](https://viteplus.dev/guide/upgrade)

## 来源清单

所有来源均为官方一手资料，访问/核对日期为 2026-08-21：

- [Vite+ Creating a Project](https://viteplus.dev/guide/create)
- [Vite+ Configuring Vite+](https://viteplus.dev/config/)、[Build Config](https://viteplus.dev/config/build)、[Test Config](https://viteplus.dev/config/test)
- [Vite+ Migrate](https://viteplus.dev/guide/migrate)、[Migration Rules](https://viteplus.dev/guide/migrate-rules)、[Upgrading Vite+](https://viteplus.dev/guide/upgrade)
- [Vite+ Installing Dependencies](https://viteplus.dev/guide/install)、[Environment](https://viteplus.dev/guide/env)、[Check](https://viteplus.dev/guide/check)、[Test](https://viteplus.dev/guide/test)
- [Vite+ `0.2.9` CLI package metadata](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/cli/package.json)、[core package metadata](https://raw.githubusercontent.com/voidzero-dev/vite-plus/v0.2.9/packages/core/package.json)
- [Vite Getting Started](https://vite.dev/guide/)、[Features](https://vite.dev/guide/features.html)、[Plugins](https://vite.dev/plugins/)
- [Vite official `template-react-ts` package.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)、[vite.config.ts](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/vite.config.ts)、[tsconfig.app.json](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/tsconfig.app.json)
- [`@vitejs/plugin-react` official README](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/README.md)、[package.json](https://raw.githubusercontent.com/vitejs/vite-plugin-react/main/packages/plugin-react/package.json)
- [React Installation](https://react.dev/learn/installation)、[Add React to an Existing Project](https://react.dev/learn/add-react-to-an-existing-project)、[Using TypeScript](https://react.dev/learn/typescript)、[`createRoot`](https://react.dev/reference/react-dom/client/createRoot)
- [Vitest Getting Started](https://vitest.dev/guide/)、[Config](https://vitest.dev/config/)、[Test Environment](https://vitest.dev/guide/environment)、[Browser Mode](https://vitest.dev/guide/browser/)
