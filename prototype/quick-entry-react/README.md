# React 快速记录交互原型

这是 Wayfinder #16 的一次性 UI 原型，不是生产代码，也不接入真实 API 或数据库。
原型通过 React 19 的 ESM CDN 仅用于免安装预览；正式项目会使用 Vite+ 的 npm 依赖，不沿用该 CDN 方案。

运行方式：

    python3 -m http.server 4173 --directory prototype/quick-entry-react

然后打开 http://localhost:4173/?variant=B。

当前只保留 B：时间线优先 + 底部快捷栏。数据只存在内存，刷新页面会重置。
