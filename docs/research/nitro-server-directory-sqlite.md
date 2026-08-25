# Nitro `server/` 目录与 SQLite 官方能力

研究快照：2026-08-21  
研究范围：只采用 Nitro、Vite+、H3、Nitro 所依赖的 db0，以及 Node.js/SQLite 官方资料；不采用博客、论坛、issue 讨论或第三方教程。

## 结论先行

1. `server/` 不是 Nitro 自动扫描的唯一“魔法目录”；它是通过 `serverDir` 配置指定的扫描根。本仓库已配置 `serverDir: "./server"`，路由和服务端工具统一位于根目录 `server/` 下。
2. Nitro 负责文件系统发现和编译路由，H3 负责运行时的事件处理器、路由匹配和响应。一个路由文件导出一个默认 H3 handler；文件名决定 URL、HTTP 方法、动态参数和环境。
3. Nitro 原生提供两条前端静态服务路径：`public/` 文件直接公开；根部 `index.html` 可作为未匹配请求的 renderer，从而支持 SPA fallback。生产构建会把公开资源复制到 `.output/public/`。
4. Nitro 的 SQL 层目前仍是 experimental。启用 `experimental.database` 后，默认连接是 SQLite，Nitro 文档给出的默认运行时文件是 `.data/db.sqlite`；本仓库通过 `options.name: "feed-time"` 使用 `.data/feed-time.sqlite`。通过 `useDatabase()` 获取连接，用 `db.sql`、`db.exec` 和 `db.prepare` 执行 SQL。
5. 当前 `connector: "sqlite"` 走 db0 的 `node-sqlite` 别名，即 Node 原生 `node:sqlite`。本仓库在 `package.json` 用 `engines.node` 固定为 `^22.18.0 || >=24.11.0`，这是同时满足 Vite+、Nitro 和当前 SQLite connector 的交集；`docs/deployment.md` 有意不重复维护运行时说明。
6. 对新数据库，最小可靠方案是一次性的规范 DDL bootstrap、明确的主键/唯一/非空/检查/外键约束、参数化 DML、一次初始化的并发门闩，以及把 `.data/` 当作可写且持久化的运行时状态。对已经使用当前快照模型的数据库，结构变化必须增加显式版本迁移；不兼容的快照前旧模型仍按重置策略处理。`CREATE TABLE IF NOT EXISTS` 只保证“缺表时创建”；如果同名表已经存在但结构不同，它不会替你升级结构。

## 1. 本仓库的适用关系

仓库当前在 `vite.config.ts` 中注册 `nitro/vite`，并传入：

```ts
nitro({
  serverDir: "./server",
  experimental: { database: true },
  database: {
    default: {
      connector: "sqlite",
      options: { name: "feed-time" },
    },
  },
});
```

按 Nitro 的官方配置语义，`serverDir` 是扫描 routes、middleware、plugins 等内容的 server directory；当前配置会直接扫描 `server/routes/` 和 `server/utils/`。[Nitro Routing：配置参考](https://nitro.build/docs/routing)、[Nitro 官方 Vite 集成示例](https://nitro.build/)

仓库的 `docs/deployment.md` 只声明文档范围，不承载 Node 版本契约；当前版本契约位于 `package.json` 的 `engines.node`。它取 Vite+ `^20.19.0 || ^22.18.0 || >=24.11.0`、Nitro `^20.19.0 || >=22.12.0` 与 SQLite connector 的交集，故项目使用 `^22.18.0 || >=24.11.0`。[仓库 package manifest](../../package.json)、[仓库部署说明](../../docs/deployment.md)、[db0 SQLite connector](https://db0.unjs.io/connectors/sqlite)

仓库当前 `server/utils/db.ts` 负责规范化 schema 的初始化、版本门闩，以及从 `0009-final-snapshot-reset` 到 `0010-record-updater` 的兼容迁移；不兼容的快照前旧数据库仍不读取或迁移业务数据，而是按当前重置策略重新建立结构。[当前数据库 helper](../../server/utils/db.ts)

## 2. `server/` 目录约定与 handler discovery

### 2.1 扫描根和特殊文件不是一回事

Nitro 的官方配置中，`serverDir` 用于扫描 routes、middleware、plugins 等内容；`routesDir` 默认是 `routes`，`apiDir` 默认是 `api`，`apiBaseURL` 默认是 `/api`。`serverDir` 本身默认可以是 `false`，所以是否存在一个名为 `server/` 的目录取决于项目配置，而不是 Nitro 的硬编码要求。[Nitro Routing：配置参考](https://nitro.build/docs/routing)

`server.ts` 是另一种概念：它是一个 server entry 文件，默认在项目根部自动发现，作为所有请求的 Web-compatible handler；`server.node.ts` 则表示 Node 风格的 `(req, res)` handler。它不是 `server/` 目录下普通路由文件的替代命名方式。[Nitro Server Entry](https://nitro.build/docs/server-entry)

### 2.2 官方目录和 URL 映射

假设 `serverDir: "./server"`，下面的映射是 Nitro 当前官方文档和扫描器实现共同支持的形式：

| 文件位置                            | 结果                    | 说明                                                         |
| ----------------------------------- | ----------------------- | ------------------------------------------------------------ |
| `server/routes/api/health.ts`       | `ANY /api/health`       | `routesDir` 下的相对路径直接成为 URL；`api` 是路径的一部分。 |
| `server/api/health.ts`              | `ANY /api/health`       | `apiDir` 下的相对路径自动加默认 `/api` 前缀。                |
| `server/routes/users.get.ts`        | `GET /users`            | 文件名的 HTTP method suffix 限定方法。                       |
| `server/routes/users/[id].patch.ts` | `PATCH /users/:id`      | `[id]` 是动态参数，可从 H3 event 读取。                      |
| `server/routes/docs/[...slug].ts`   | `ANY /docs/**:slug`     | catch-all 参数捕获剩余路径。                                 |
| `server/routes/(admin)/reports.ts`  | `ANY /reports`          | 括号目录用于分组，不进入 URL。                               |
| `server/middleware/auth.ts`         | `/**` middleware        | `middleware/` 下的文件自动注册为全局 middleware。            |
| `server/plugins/init.ts`            | 启动时执行一次的 plugin | `plugins/` 下的文件自动注册；文件名决定顺序。                |

Nitro 文档明确展示了 `routes/api/test.ts -> /api/test`、`.get.ts`/`.post.ts` method suffix、嵌套目录和动态参数。官方扫描器实现则按 `apiDir` 加 `/api` 前缀、按 `routesDir` 不加前缀扫描，并把 `index`、动态参数、括号分组和 method/environment suffix 转成路由元数据。[Nitro Routing](https://nitro.build/docs/routing)、[Nitro 官方 route scanner](https://github.com/nitrojs/nitro/blob/main/src/scan.ts#L613-L718)

### 2.3 文件发现规则

- 每个文件定义一个 handler；handler 是默认导出的函数，接收 `H3Event` 并返回响应值。`defineHandler` 提供类型辅助，但 H3 明确说明它是可选的。
- 文件名可以追加 `.get`、`.post`、`.put`、`.patch`、`.delete`、`.head`、`.options`、`.connect`、`.trace` 等 method suffix；没有 suffix 时按通用 handler 处理。
- `[name]` 产生动态参数，`[...name]` 产生 catch-all；目录名可以嵌套；`(group)` 只组织文件，不改变 URL。
- `.dev`、`.prod`、`.prerender` 可以把 handler 限定到特定构建环境；`ignore` 配置可以排除扫描文件。
- Nitro 会编译路由，并为 handler 做代码分割；官方文档说明各 route chunk 可在第一次请求时按需加载。因此数据库初始化不能依赖“每个 route 模块恰好只 import 一次”这一未经声明的应用假设，应使用显式的一次性初始化门闩。

H3 本身并不扫描文件系统。H3 的原生模型是 `new H3()` 后用 `app.on`、`app.get`、`app.post` 或 `app.all` 程序化注册路由；Nitro 把文件名扫描结果注册到 H3。这个边界解释了为什么路由文件只需要满足 H3 handler 契约，而不需要在每个文件中手写 `app.get(...)`。[H3 Event Handlers](https://h3.dev/guide/basics/handler)、[H3 Routing](https://h3.dev/guide/basics/routing)、[H3 API：H3 class](https://h3.dev/guide/api/h3)

`server/utils/` 不是 Nitro route scanner 的 handler 目录；它作为普通模块目录被 `server/routes/` 中的 handler 导入。当前 scanner 明确扫描的是 middleware、`apiDir`、`routesDir`，另外单独扫描 plugins/tasks/modules，并没有把任意 utils 文件变成 HTTP route。[Nitro 官方 route scanner](https://github.com/nitrojs/nitro/blob/main/src/scan.ts#L613-L754)

## 3. 静态前端托管和请求顺序

### 3.1 `public/` 公开静态资源

Nitro 会自动服务根部 `public/` 中的文件，例如 `public/favicon.svg` 对应 `/favicon.svg`。公开资源带有 ETag、Last-Modified 等缓存元数据；生产构建会把它们复制到 `.output/public/`，并把资源 manifest 嵌入 server bundle。[Nitro Assets](https://nitro.build/docs/assets)

在默认启用静态资源服务的 preset 中，Nitro 在 route middleware 和具体 route 之前检查 `public/`；命中后直接返回，不继续执行后续 middleware 或 route。这样前端构建出来的 JS/CSS/图标可以由同一个 Node Nitro 进程提供，而 API route 仍然保持动态。[Nitro Lifecycle](https://nitro.build/docs/lifecycle)

### 3.2 `index.html` renderer 和 SPA fallback

Nitro 默认会在项目 source dir 查找 `index.html`。找到后，它可以作为未匹配 API/route 的 renderer：例如 `/api/health` 由 API route 处理，而 `/` 等没有服务端具体 route 的路径返回 React 前端 shell。没有模板语法时可以按静态 HTML 处理；生产环境静态模板会内联到 server bundle。[Nitro Renderer](https://nitro.build/docs/renderer)

请求生命周期的核心顺序是：`request` hook → 静态资源 → route rules → 全局 middleware → routed middleware → 具体 routes → 未匹配时的 server entry → renderer。静态资源命中会提前结束；具体 API route 优先于 catch-all server entry，renderer 负责剩下的前端页面请求。[Nitro Lifecycle](https://nitro.build/docs/lifecycle)、[Nitro Server Entry](https://nitro.build/docs/server-entry)

如果不用 Nitro 的 `public/` 集成而是直接构造 H3 应用，H3 提供 `serveStatic`，但调用者必须实现 `getContents` 和 `getMeta`；后者用于 HEAD 请求和 Last-Modified/304。对 Nitro 应用来说，优先使用 Nitro 的 `public/` 约定，而不是在每个 route 中重复实现静态文件服务。[H3 Static Assets](https://h3.dev/examples/serve-static-assets)

## 4. Nitro / db0 / Node 的 SQLite API

### 4.1 Nitro 高层 API

Nitro 的数据库能力当前标记为 experimental，必须打开：

```ts
export default defineConfig({
  experimental: { database: true },
  database: {
    default: {
      connector: "sqlite",
      options: { name: "feed-time" },
    },
  },
});
```

启用后，默认连接是 SQLite；Nitro 官方文档给出的默认文件是 `.data/db.sqlite`，并说明它适用于开发和 Node.js-compatible production deployment。`useDatabase()` 默认取 `default` 连接，也可以传入命名连接；数据库实例在第一次使用时 lazy 创建，并按连接名缓存，未配置的连接名会报错。[Nitro Database](https://nitro.build/docs/database)

当前文档化 API 为：

- `useDatabase(name?)`：取得数据库连接；开启 experimental database 时可由 Nitro auto-import。
- `db.sql\`...\``：tagged template SQL；插值值自动作为绑定参数，适合用户输入。结果包含 `rows`，写入结果还可包含 `changes`和`lastInsertRowid`。
- `db.exec(sql)`：执行 raw SQL 字符串，适合可信的 schema/DDL bootstrap；不要把请求数据拼入其中。
- `db.prepare(sql)`：为重复执行准备 statement，再通过 bind 后的 statement API 查询。

Nitro 文档明确把 `db.sql` 的参数绑定描述为防 SQL injection 的用法；db0 另行警告，所谓 static parameters（例如动态表名）不会被 sanitise，不能把不可信的 request body 作为这类参数。[Nitro Database](https://nitro.build/docs/database)、[db0 Getting Started](https://db0.unjs.io/guide)

### 4.2 SQLite connector 和 Node 版本

Nitro 的 connector 列表中，`sqlite` 是 Node.js built-in SQLite 的别名，`node-sqlite` 是显式名称；此外还有 `better-sqlite3`、`sqlite3`、Bun SQLite、libSQL 等 connector。db0 的 SQLite 文档当前推荐 `node-sqlite`，说明它使用 `node:sqlite`、Node.js ≥22.5、无需额外依赖；同一页还标注 `sqlite3` 已不再维护。[Nitro Database](https://nitro.build/docs/database)、[db0 SQLite connector](https://db0.unjs.io/connectors/sqlite)

如果直接使用 Node 原生层，Node 官方 `node:sqlite` API 提供：

- `new DatabaseSync(path[, options])` 创建文件或 `:memory:` 数据库连接；该类的 API 是同步执行的。
- `database.exec()` 执行 SQL，`database.prepare()` 创建 prepared statement；statement 提供 `.run()`、`.get()`、`.all()`、`.iterate()` 等操作。
- `enableForeignKeyConstraints` 可在连接创建时打开，Node 文档当前默认值为 `true`；`timeout` 是等待锁的 busy timeout，默认值为 `0`。
- `database.createTagStore()` 可缓存 tagged prepared statements；`sqlite.backup()` 提供在线备份 API。Node 官方页面同时记录了它们的版本历史：TagStore 是较新的 Node 版本能力，`backup()` 在 Node 22.16.0 起可用；本仓库 `engines.node` 的基线为 `^22.18.0 || >=24.11.0`，使用这些可选底层 API 前仍应按实际 Node minor 版本验证。

Nitro 应用通常应优先使用 `useDatabase()` 的 db0 抽象，而不是在 route 中另开一个 `DatabaseSync` 连接；原生 API 主要用于理解 connector 的运行时限制或确实需要底层能力时。[Node.js `node:sqlite`](https://nodejs.org/api/sqlite.html)

## 5. 新数据库 bootstrap 与兼容迁移边界

这里的“无 legacy migration”只针对快照模型之前的旧生产库：不为早期固定类型、旧列名或缺失快照的数据编写兼容层。当前快照模型内的增量结构变化则必须通过显式版本迁移完成，例如 `0010-record-updater` 会为已标记的 `0009` 数据库补列并回填最近更新者。它不意味着可以省略 schema bootstrap；第一次启动仍必须把空数据库变成一个可用数据库。

### 5.1 Schema bootstrap

建议把初始 schema 视为一份唯一的、可审阅的 DDL：按父表到子表的顺序创建表、索引和约束，启动时一次执行并在进程内共享同一个初始化 Promise。Nitro 的 `useDatabase()` 已经按连接名 lazy/cache 连接，但它不会替应用定义表结构或提供 migration runner；文档化的能力是执行 SQL。[Nitro Database](https://nitro.build/docs/database)

`CREATE TABLE IF NOT EXISTS` 适合让“空库首次启动”和重复启动幂等，但 SQLite 官方明确规定：同名表已经存在时，该命令 simply has no effect，不会比较或修正现有列、约束和索引。因此在 fresh-only 策略下，应把结构不符的已有数据库视为运维错误/需要显式处理的状态，而不能把 `IF NOT EXISTS` 当成迁移系统。[SQLite CREATE TABLE](https://www.sqlite.org/lang_createtable.html)

初始 DDL 应尽量把不变量交给数据库：SQLite 支持 `PRIMARY KEY`、复合主键、`UNIQUE`、`NOT NULL`、`CHECK`、`FOREIGN KEY`，也支持可选的 strict typing。外键关系的父键应是 primary key 或表级 unique key；子表外键列应建立索引以避免关联操作退化。[SQLite CREATE TABLE](https://www.sqlite.org/lang_createtable.html)、[SQLite Foreign Key Support](https://www.sqlite.org/foreignkeys.html)

SQLite 原生默认可能不启用外键 enforcement；SQLite 官方建议应用显式设置所需行为，Node `DatabaseSync` 则提供并默认开启 `enableForeignKeyConstraints`。因此新 schema 不应依赖“某个连接恰好默认开启外键”，应在所选 connector 的初始化策略中确认并固定它。[SQLite Foreign Key Support](https://www.sqlite.org/foreignkeys.html)、[SQLite PRAGMA `foreign_keys`](https://sqlite.org/pragma.html)、[Node.js `node:sqlite`](https://nodejs.org/api/sqlite.html)

### 5.2 请求初始化和事务边界

Nitro plugin 在 server startup 执行一次，文件名决定顺序；plugin 函数本身必须同步，但其注册的 lifecycle hook 可以异步。可据此选择启动阶段初始化，或在第一条数据库请求前用共享 Promise 做一次性 gate；无论选哪种方式，都不应让每个 HTTP 请求重复运行完整 DDL。[Nitro Plugins](https://nitro.build/docs/plugins)、[Nitro Lifecycle](https://nitro.build/docs/lifecycle)

SQLite 支持多个并发读事务，但同一数据库只有一个并发写事务；另一个连接正在写时，写入可能返回 `SQLITE_BUSY`。因此涉及多表写入的业务应使用短事务、尽快提交，并对锁等待/重试策略做显式决定。若直接依赖 Node `DatabaseSync`，官方文档给出的 busy timeout 默认是 `0`，不能假定它会自动等待。[SQLite Transactions](https://www.sqlite.org/lang_transaction.html)、[Node.js `node:sqlite`](https://nodejs.org/api/sqlite.html)

### 5.3 WAL、文件和备份

WAL 不是 Nitro database API 自动承诺的默认设计；若决定通过 `PRAGMA journal_mode=WAL` 使用它，SQLite 会在数据库旁维护 `-wal`，通常还会有 `-shm`。官方明确说 WAL 属于数据库的持久状态：复制或移动数据库时把主文件与 WAL 分开可能丢失已提交事务或造成损坏。[SQLite WAL](https://www2.sqlite.org/wal.html)、[SQLite WAL file format](https://sqlite.org/walformat.html)、[SQLite PRAGMA `journal_mode`](https://sqlite.org/pragma.html)

生产备份不要在服务仍可能写入时盲目复制本项目的 `.data/feed-time.sqlite`。SQLite 官方指出，在线备份 API 能以 snapshot 方式复制 live database，并缩短对写入者的阻塞；在包含该 API 的 Node 版本中，Node 原生层也暴露了 `sqlite.backup()`。若采用“停服务后复制”的简单策略，则应确保连接已关闭，并把同目录的 journal/WAL 状态一起纳入运维方案。[SQLite Online Backup API](https://www.sqlite.org/backup.html)、[Node.js `sqlite.backup`](https://nodejs.org/api/sqlite.html)

由本项目运行时路径 `.data/feed-time.sqlite` 和 Node 生产输出 `.output/` 可以推出一个部署约束：`.data/` 是运行时可写数据，不应被当作构建产物或 `public/` 静态资源；生产进程的工作目录/路径配置必须稳定，数据库目录必须可写且要放在持久化备份范围内。这是对官方路径和输出布局的部署推论，而非 Nitro 自动替你完成的持久卷配置。[Nitro Database](https://nitro.build/docs/database)、[Nitro Node.js runtime](https://nitro.build/deploy/runtimes/node)、[Nitro Assets](https://nitro.build/docs/assets)

### 5.4 运行时选择

`node-sqlite` 依赖 Node 原生 `node:sqlite`，所以该方案与 Nitro 的 Node preset 相容，但不能直接假定能搬到 Cloudflare/Deno/Bun/edge preset。Nitro 可以为不同目标生成不同 output，db0 也提供 D1、Bun SQLite、libSQL 等其他 connector；如果以后改变生产 runtime，应把“数据库 connector + schema/bootstrap + backup 语义”作为一组重新验证，而不是只换 Nitro preset。[Nitro Deploy](https://nitro.build/deploy)、[Nitro Node.js runtime](https://nitro.build/deploy/runtimes/node)、[db0 SQLite connector](https://db0.unjs.io/connectors/sqlite)、[db0 Connectors](https://db0.unjs.io/connectors)

## 6. Vite+ 生产构建与 Nitro runtime

Vite+ 的命令分为 built-in command 和项目 script：

| 命令           | 官方语义                                                 | 本仓库的含义                                                                  |
| -------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `vp dev`       | 启动内置 Vite dev server                                 | 加载 `vite.config.ts` 中的插件，包含 Nitro Vite plugin。                      |
| `vp build`     | 内置 Vite production build；使用标准 Vite config/plugins | 不会自动执行同名 `package.json` script，但会执行 Vite 配置中的 Nitro plugin。 |
| `vp run build` | 执行 `package.json` 的 `build` script                    | 当前仓库脚本是 `tsc && vp build`。                                            |
| `vp preview`   | `vp build` 后本地预览 production build                   | 适合本地检查；不是部署到 Node 生产机的权威启动方式。                          |

Vite+ 官方明确说明 `vp build`、`vp dev`、`vp preview` 使用标准 Vite configuration，并且 built-in command 不会被 `package.json` 中同名 script 覆盖；要执行 script 必须用 `vp run <name>`。[Vite+ Getting Started](https://viteplus.dev/guide/)、[Vite+ Build](https://viteplus.dev/guide/build)、[Vite+ Dev](https://viteplus.dev/guide/dev)、[Vite+ Run](https://viteplus.dev/guide/run)、[Vite+ Build Config](https://viteplus.dev/config/build)

Nitro 的 Node.js preset 是默认 production output。官方 Node runtime 文档给出的流程是 build 后运行 `node .output/server/index.mjs`，并把整个 `.output` 目录作为可部署产物；可通过 `NITRO_PORT`/`PORT` 和 `NITRO_HOST`/`HOST` 调整监听地址。[Nitro Node.js runtime](https://nitro.build/deploy/runtimes/node)、[Nitro Deploy](https://nitro.build/deploy)

对本仓库的实际生产路径，建议把命令语义理解为：

```text
vp run build                 # 若要执行仓库完整 build script
node .output/server/index.mjs # Node production runtime
```

若只执行 `vp build`，它仍是合法的 Vite production build，但不会额外执行仓库 `tsc` script；若只执行 `vp preview`，它是本地预览，不应替代对 `.output/server/index.mjs` 的生产冒烟验证。上面关于本仓库的部分是由仓库 `package.json`/`vite.config.ts` 与 Vite+/Nitro 官方命令语义合并得到的适用性结论。

## 7. 建议的 schema 与部署决策清单

在不修改本 ticket 范围之外文件的前提下，后续实现应明确以下决策：

1. 保持 Node preset + Nitro experimental database + `connector: "sqlite"`，还是改用另一个 connector；若保持当前配置，CI、开发机和部署机统一 `package.json` 声明的 Node `^22.18.0 || >=24.11.0`。
2. 把一份 canonical DDL 作为新库 bootstrap；当前模型后续变化使用显式版本迁移，明确列探测、`ALTER TABLE`、旧数据复制或回填的适用版本；对不兼容的快照前模型仍执行重置。
3. 用共享 Promise/启动 gate 确保 schema 完成后才处理需要数据库的请求；把 schema bootstrap 失败视为启动/请求失败，不静默继续。
4. 所有请求数据通过 `db.sql` 参数绑定或 prepared statement 进入 SQL；`db.exec` 仅用于可信的固定 schema SQL。
5. 设计短写事务和锁等待策略；明确是否启用 WAL，并把 `db`、`-wal`、`-shm` 与在线备份/停机备份流程一起测试。
6. 把 `.data/` 当作持久化运行时目录，与 `.output/` 构建产物分开备份；不得把 SQLite 文件放进 `public/` 或 server assets。
7. 在首次部署验收中验证：空目录能创建数据库、所有表和外键存在、二次启动不会破坏 schema、并发写入的 `SQLITE_BUSY` 行为可接受、重启后数据仍在、生产 Node entry 能同时提供静态前端和 API。

## 8. 官方来源索引

- Nitro：[Routing](https://nitro.build/docs/routing)、[Server Entry](https://nitro.build/docs/server-entry)、[Assets](https://nitro.build/docs/assets)、[Renderer](https://nitro.build/docs/renderer)、[Lifecycle](https://nitro.build/docs/lifecycle)、[Plugins](https://nitro.build/docs/plugins)、[Database](https://nitro.build/docs/database)、[Deploy](https://nitro.build/deploy)、[Node.js runtime](https://nitro.build/deploy/runtimes/node)、[官方 route scanner source](https://github.com/nitrojs/nitro/blob/main/src/scan.ts)。
- Vite+：[Getting Started](https://viteplus.dev/guide/)、[Dev](https://viteplus.dev/guide/dev)、[Build](https://viteplus.dev/guide/build)、[Run](https://viteplus.dev/guide/run)、[Build Config](https://viteplus.dev/config/build)。
- H3：[Getting Started](https://h3.dev/guide)、[Event Handlers](https://h3.dev/guide/basics/handler)、[Routing](https://h3.dev/guide/basics/routing)、[H3 API](https://h3.dev/guide/api/h3)、[Static Assets](https://h3.dev/examples/serve-static-assets)。
- Nitro 相关 db0：[Getting Started](https://db0.unjs.io/guide)、[SQLite connector](https://db0.unjs.io/connectors/sqlite)、[Connectors](https://db0.unjs.io/connectors)。
- Node/SQLite：[Node.js `node:sqlite`](https://nodejs.org/api/sqlite.html)、[SQLite CREATE TABLE](https://www.sqlite.org/lang_createtable.html)、[Transactions](https://www.sqlite.org/lang_transaction.html)、[Foreign Keys](https://www.sqlite.org/foreignkeys.html)、[PRAGMA](https://sqlite.org/pragma.html)、[WAL](https://www2.sqlite.org/wal.html)、[WAL file format](https://sqlite.org/walformat.html)、[Online Backup API](https://www.sqlite.org/backup.html)。
