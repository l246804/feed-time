# 喂养时光

面向家庭照护者的宝宝喂养与照护记录应用：记录喂养、尿布、体温和特殊事件，按时间线查看历史，并提供基础统计。

## 技术栈

- 前端：React 19 + TypeScript + Base UI (`@base-ui/react`) + UnoCSS
- 图标：UnoCSS `preset-icons` + Iconify Lucide 图标集
- 后端：Nitro v3 + H3，服务端代码统一位于根目录 `server/`
- 数据：Nitro Database + SQLite；新库使用规范化 schema，不迁移尚未投入使用的旧库
- 构建与测试：Vite+ (`vp`)、Oxlint/Oxfmt、Vitest、Testing Library

## 开发

```bash
vp install
vp dev
```

## 检查与测试

```bash
vp check
vp test
vp run build
```

`vp run build` 会先执行 TypeScript 检查，再生成前端和 Nitro 生产产物。

## 文档

- 领域词汇：[CONTEXT.md](CONTEXT.md)
- 架构决策：[docs/adr/](docs/adr/)
- 验收走查：[docs/acceptance.md](docs/acceptance.md)
- Agent 协作：[docs/agents/](docs/agents/)
