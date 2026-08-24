# 喂养时光

面向家庭照护者的宝宝日常记录应用：家庭可以动态定义记录类型及数值、文本、字典字段，并按时间线查看历史。

## 技术栈

- 前端：React 19 + TypeScript + Material UI v9 应用外壳；尚未迁移的页面暂时继续使用 Base UI 与 UnoCSS
- 图标与日期时间：Material Icons + MUI X Community 日期时间选择器；旧页面图标暂时继续使用 Iconify Lucide
- 后端：Nitro v3 + H3，服务端代码统一位于根目录 `server/`
- 数据：Nitro Database + SQLite；版本化迁移会保留旧版记录、修订版本和状态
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
