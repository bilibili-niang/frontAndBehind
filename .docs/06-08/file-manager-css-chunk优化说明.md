# 文件管理系统 CSS Chunk 优化说明

## 需求
- 定位 `frontApps/apps/file-manager` 当前最大的 CSS chunk 分别来自哪个页面或哪个包。
- 把不需要首屏全局加载的样式改成按页面或按需懒加载，减轻 DevTools Elements 面板卡顿。

## 改动文件
- `R:\frontAndBehind\frontApps\apps\file-manager\src\main.ts`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\styles\global-styles.ts`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\styles\theme-core.scss`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\views\Settings\index.tsx`

## 最大 CSS chunk 来源定位
- 首屏主 chunk `index-CLQccO7z.css` 主要来自 `@pkg/styles` 全局入口。
- 其中最大体积来自 `frontApps/packages/styles/src/theme.scss`，它把 `light/dark` 加上所有 `primary-color=*` 主题变量一次性打进首屏。
- 次大 chunk `index-CT-dI04P.css` 主要来自 `monaco-editor`，对应文件编辑器弹窗链路。
- 第三块 `index-Acb7OR4V.css` 主要来自 `plyr/dist/plyr.css`，对应视频预览链路。

## 关键代码位置
- `R:\frontAndBehind\frontApps\apps\file-manager\src\styles\theme-core.scss`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\styles\global-styles.ts`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\main.ts`
- `R:\frontAndBehind\frontApps\apps\file-manager\src\views\Settings\index.tsx`

## 改动作用
- 不再在 `file-manager` 首屏直接引入整包 `@pkg/styles`。
- 改为只加载首屏必需的基础样式：
  - normalize
  - base
  - cursor
  - icon-park
  - scroller
  - atomic text/layout/border-radius
  - `light/dark + blue` 默认主题变量
- 其它扩展主题色样式改为按需动态加载：
  - 本地保存的主色不是 `blue` 时启动阶段再补载。
  - 进入设置页时补载，保证主题色配置页仍可正常预览与切换。

## 风险与验证方式
- 风险：
  - 如果某些页面隐式依赖非 `blue` 主色变量，但未经过启动补载或设置页补载，可能出现主题色变量缺失。
- 验证方式：
  - 执行 `pnpm -C R:\frontAndBehind\frontApps\apps\file-manager build`
  - 对比构建产物中首屏 CSS chunk 大小变化。
  - 进入默认首页、设置页、文件编辑器、视频预览页，分别检查样式是否正常。
