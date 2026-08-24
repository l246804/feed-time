---
status: superseded by ADR-0006
---

# React UI 组件优先与 UnoCSS 样式基线

React 前端优先直接使用 Base UI (`@base-ui/react`) 和原生语义 HTML；凡是组件库已经覆盖的交互，不重复实现同类自定义组件或交互逻辑。自定义 React 组件只用于记录时间线、记录组、记录编辑器等产品领域组合，或补足 Base UI 未覆盖的明确能力；自定义样式只用于产品布局、主题、间距和视觉状态，不重新实现弹层定位、焦点管理、键盘导航、Drawer/Dialog 等组件行为。

手机主页面使用“记录 / 新增 / 统计 / 设置”底部导航。新增记录采用基于浏览器 history 的全屏两步流程；记录详情、编辑和类型配置也使用全页跳转，不以 Drawer/Dialog 承载记录主流程。每个子页面采用固定的页头、`minmax(0, 1fr)` 单一滚动区和可选页脚，避免移动端弹层手势与嵌套滚动冲突。记录类型使用 Base UI ToggleGroup/Toggle，并允许横向滚动；日期时间继续使用原生 `datetime-local`，因为 Base UI 当前没有日期选择器。

样式统一使用 UnoCSS，通过 Vite 插件和根目录 `uno.config.ts` 接入；基础预设采用官方当前的 `preset-wind3`，不使用已弃用的 `preset-uno`。图标采用 UnoCSS 的 `preset-icons`，通过 Iconify 的 `@iconify-json/*` 数据包按需提供图标，默认使用 Lucide 图标集并以 `i-lucide:*` 类名引用，不引入 `lucide-react` 或其他图标 React 组件库。项目不同时混用 Radix、React Aria、Headless UI、Tailwind 或 CSS-in-JS。

这样可以让组件行为集中由 Base UI 维护，视觉实现保持轻量且统一，同时避免为简单场景积累过多自定义组件、样式文件和重复依赖。

依据：[Base UI 官方介绍](https://base-ui.com/react/overview/about)、[UnoCSS Vite 集成](https://unocss.dev/integrations/vite)、[UnoCSS 预设](https://unocss.dev/presets/)、[UnoCSS 图标预设](https://unocss.dev/presets/icons.html)、[Iconify 的 UnoCSS 集成](https://iconify.design/docs/usage/css/unocss/)。
