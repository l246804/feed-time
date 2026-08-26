# 喂养时光

面向家庭照护者的宝宝日常记录应用：家庭可以动态定义记录类型及数值、文本、字典字段，并按时间线查看历史。

## 技术栈

- 前端：React 19 + TypeScript + Material UI v9，界面与表单统一使用 MUI 组件
- 图标与日期时间：Material Icons 与免费的 MUI X 日期时间选择器
- 后端：Nitro v3 + H3，服务端代码统一位于根目录 `server/`
- 数据：Nitro Database + SQLite；首次初始化或该版本迁移时重建规范表结构，记录保存类型定义快照并通过修订表记录历史版本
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

## 部署

生产构建入口是 `.output/server/index.mjs`；用户级 `systemd` 服务实际运行独立 release
下的 `current/server/index.mjs`。服务单元和完整发布步骤见
[`docs/deployment.md`](docs/deployment.md)。

## 文档

- 领域词汇：[CONTEXT.md](CONTEXT.md)
- 架构决策：[docs/adr/](docs/adr/)
- 验收走查：[docs/acceptance.md](docs/acceptance.md)
- Agent 协作：[docs/agents/](docs/agents/)
