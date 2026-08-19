# 喂时 · 喂养记录

供家庭照护者共同记录宝宝喂养、尿布与体温的局域网应用：手机打开页面点几下即可完成一条记录，平板（Windows + WSL）常开当服务器。

## 技术栈

- 前端：Vue 3 + TypeScript + Varlet + UnoCSS，PWA 可安装外壳（无离线缓存）
- 后端：Nitro v3（REST API，SQLite 存储）
- 构建：Vite+（`vp` CLI）
- 测试：Vitest（REST API 集成测试 + 前端纯逻辑单测 + 生产服务冒烟）

## 开发

```bash
vp install   # 安装依赖
vp dev       # 单进程同时提供前端与 API
```

## 检查与测试

```bash
vp check     # 格式化、lint、类型检查
vp test      # 全部测试（含生产构建冒烟）
vp build     # 产出 .output/
```

## 部署（家庭局域网）

Windows + WSL 内启动生产服务，手机在同一局域网访问。完整说明见
[docs/deployment.md](docs/deployment.md)，核心三步：

```bash
vp build
node .output/server/index.mjs   # Node 需 ^20.19 || >=22.12
# 手机浏览器打开 http://<WSL 主机局域网 IP>:3000
```

## 文档

- 领域词汇：[CONTEXT.md](CONTEXT.md)
- 架构决策：[docs/adr/](docs/adr/)
- 验收走查：[docs/acceptance.md](docs/acceptance.md)
- Agent 协作：[docs/agents/](docs/agents/)

> 快速记录交互原型（A/B/C 三变体）作为 primary source 保留在
> `prototype/quick-entry` 分支（commit `934e839`），主分支不携带副本。
