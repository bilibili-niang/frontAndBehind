# admin 主题样式迁移到 --ice-color-* 体系（开发文档）

## 1. 背景与目标

当前 `frontApps` 内运行着两套主题 CSS 变量体系：

- 旧体系（仅 admin 在用）：
  - `--v-color-bg-50` ~ `--v-color-bg-950`（深浅色背景）
  - `--color-1` ~ `--color-10`（Material 调色板，6 档为主色）
  - `--v-theme-primary`（通过 `var(--color-6)` 映射）
  - 变量定义文件：[frontApps/apps/admin/src/styles/theme.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/theme.scss)
- 新体系（packages 与 file-manager 优先使用）：
  - `--ice-color-bg-50` ~ `--ice-color-bg-950`
  - `--ice-color-primary`、`--ice-color-primary-50` ~ `--ice-color-primary-950`
  - 变量定义文件：[frontApps/packages/styles/src/theme.scss](file:///Z:/notebook/apiTemp/frontApps/packages/styles/src/theme.scss)
  - 入口装载：[frontApps/packages/styles/index.ts](file:///Z:/notebook/apiTemp/frontApps/packages/styles/index.ts) 第 2 行 `import './src/theme.scss'`，admin 通过 [apps/admin/src/App.tsx](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/App.tsx) 第 5 行 `import '@pkg/styles'` 已经加载到该体系

> **重要澄清**：本次迁移是把样式中引用的“运行时 CSS 变量”从 `var(--v-color-bg-*)` / `var(--color-N)` / `var(--v-theme-primary)` 切换为 `var(--ice-color-bg-*)` / `var(--ice-color-primary-*)` / `var(--ice-color-primary)`。
> **不是** 把它们替换为 Sass 变量（项目中并不存在 `$ice-color-*` 这种命名；`packages/styles/src/variables/colors-variables.scss` 中只有 `$color-blue-500` / `$color-red-300` 这类按颜色族命名的 Sass 变量）。
> 用 CSS 变量的核心理由：跟随 `[theme=light/dark]` 与 `[primary-color=xxx]` 的运行时切换；如果换成 Sass 变量会在编译期被写死，主题切换会失效。

目标：将 admin 应用以及仍在引用旧变量的地方，全部统一使用 `--ice-color-*` 体系，最终：

1. admin/main.ts 不再 `import './styles/theme.scss'`
2. 删除 `apps/admin/src/styles/theme.scss`
3. `--v-color-bg-*` / `--color-N` / `--v-theme-primary` 在仓库中不再被使用
4. `packages/ui/src/styles/settings.scss` 中“宿主映射”不再需要兜底 `--v-color-bg-*`

## 2. 影响范围（按文件）

> 引用统计基于本次迁移开始时的代码。

### 2.1 `--v-color-bg-*`（背景档位）

| 文件 | 行号 | 当前内容片段 |
|---|---|---|
| [apps/admin/src/styles/theme.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/theme.scss) | 3-13、30-40 | 定义旧 light/dark 背景档位 |
| [apps/admin/src/styles/common.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/common.scss) | 24 | 注释中提到 `--v-color-bg-*` |
| [packages/core/src/components/echarts/README.md](file:///Z:/notebook/apiTemp/frontApps/packages/core/src/components/echarts/README.md) | 47 | `background: var(--v-color-bg-50);` |
| [packages/ui/src/styles/settings.scss](file:///Z:/notebook/apiTemp/frontApps/packages/ui/src/styles/settings.scss) | 120-130 | `--ice-color-bg-*: var(--v-color-bg-*);`（宿主兜底映射） |

### 2.2 `--color-1` ~ `--color-10`

| 文件 | 行号 | 当前内容片段 |
|---|---|---|
| [apps/admin/src/styles/theme.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/theme.scss) | 55-300 | 定义 24 个 `primary-color` 主题的 `--color-1` ~ `--color-10` |
| [apps/admin/src/layouts/MainLayout/style.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/layouts/MainLayout/style.scss) | 224 | `background: var(--color-6);` |
| [packages/core/src/components/baseApp/index.tsx](file:///Z:/notebook/apiTemp/frontApps/packages/core/src/components/baseApp/index.tsx) | 29-34 | 已注释的旧映射 |
| [packages/jsf/src/theme/default/widgets/array/index.tsx](file:///Z:/notebook/apiTemp/frontApps/packages/jsf/src/theme/default/widgets/array/index.tsx) | 202 | `color: 'var(--color-4)'` |
| [packages/ui/src/styles/settings.scss](file:///Z:/notebook/apiTemp/frontApps/packages/ui/src/styles/settings.scss) | 83-113 | UI 默认值中通过 `var(--color-N)` 兜底 ice 主色 |

### 2.3 `--v-theme-primary`

定义点：

- [apps/admin/src/styles/theme.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/theme.scss) 第 303 行
- [apps/file-manager/src/App.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/App.scss) 第 17 行（light）、第 62 行（dark），值为 `25, 118, 210` / `64, 150, 255`，**注意 file-manager 此处用的是 R,G,B 数值**，需要 `rgb()` / `rgba()` 包裹使用

引用点：

| 文件 | 行号 | 当前用法 |
|---|---|---|
| [apps/admin/src/components/sourceViewer/style.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/components/sourceViewer/style.scss) | 25 | `color: var(--v-theme-primary);` |
| [apps/admin/src/layouts/MainLayout/style.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/layouts/MainLayout/style.scss) | 103 | `background: var(--v-theme-primary);` |
| [apps/file-manager/src/App.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/App.scss) | 25/30/31/34/35/70/75/76/79/80 | `rgb(var(--v-theme-primary))` / `rgba(var(--v-theme-primary), N)` |
| [apps/file-manager/src/components/FilePreviewVideoPlayer/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/FilePreviewVideoPlayer/index.scss) | 8/9/17/18 | 同上 |
| [apps/file-manager/src/components/GlassTabDropdown/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/GlassTabDropdown/index.scss) | 48 | 同上 |
| [apps/file-manager/src/components/GlassTabDropdown/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/GlassTabDropdown/index.vue) | 94 | 同上 |
| [apps/file-manager/src/views/ApiDocs/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/ApiDocs/index.vue) | 604/622 | 同上 |
| [apps/file-manager/src/views/Calculator/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Calculator/index.scss) | 104 | 同上 |
| [apps/file-manager/src/views/Countdown/index.sass](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Countdown/index.sass) | 10/15 | 同上 |
| [apps/file-manager/src/views/Countdown/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Countdown/index.vue) | 561/572 | 同上 |
| [apps/file-manager/src/views/FileSearch/components/FilePreviewPanel/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileSearch/components/FilePreviewPanel/index.scss) | 102 | 同上 |
| [apps/file-manager/src/views/FileSearch/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileSearch/index.scss) | 100/156/212/395/466/605 | 同上 |
| [apps/file-manager/src/views/FileShare/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileShare/index.scss) | 39/58 | 同上 |
| [apps/file-manager/src/views/NetworkMock/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/NetworkMock/index.vue) | 422/440 | 同上 |
| [apps/file-manager/src/views/Settings/components/RecycleBinConfigContent/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Settings/components/RecycleBinConfigContent/index.scss) | 26 | 同上 |
| [packages/decoration/src/components/decorationPage/new/components/left.scss](file:///Z:/notebook/apiTemp/frontApps/packages/decoration/src/components/decorationPage/new/components/left.scss) | 40/140 | `border-color: var(--v-theme-primary);` |
| [packages/decoration/src/components/decorationPage/new/components/PageComponentWrapper/index.scss](file:///Z:/notebook/apiTemp/frontApps/packages/decoration/src/components/decorationPage/new/components/PageComponentWrapper/index.scss) | 9 | 同上 |

## 3. 变量映射规则

| 旧变量 | 新变量 | 说明 |
|---|---|---|
| `--v-color-bg-50` | `--ice-color-bg-50` | 直接替换 |
| `--v-color-bg-100` | `--ice-color-bg-100` | 直接替换 |
| `--v-color-bg-200` | `--ice-color-bg-200` | 直接替换 |
| `--v-color-bg-300` | `--ice-color-bg-300` | 直接替换 |
| `--v-color-bg-400` | `--ice-color-bg-400` | 直接替换 |
| `--v-color-bg-500` | `--ice-color-bg-500` | 直接替换 |
| `--v-color-bg-600` | `--ice-color-bg-600` | 直接替换 |
| `--v-color-bg-700` | `--ice-color-bg-700` | 直接替换 |
| `--v-color-bg-800` | `--ice-color-bg-800` | 直接替换 |
| `--v-color-bg-900` | `--ice-color-bg-900` | 直接替换 |
| `--v-color-bg-950` | `--ice-color-bg-950` | 直接替换 |
| `--color-1` | `--ice-color-primary-50` | Material 调色板 → ice 主色档位 |
| `--color-2` | `--ice-color-primary-100` | 同上 |
| `--color-3` | `--ice-color-primary-200` | 同上 |
| `--color-4` | `--ice-color-primary-300` | 同上 |
| `--color-5` | `--ice-color-primary-400` | 同上 |
| `--color-6` | `--ice-color-primary-500` 或 `--ice-color-primary` | 主色 |
| `--color-7` | `--ice-color-primary-600` | 同上 |
| `--color-8` | `--ice-color-primary-700` | 同上 |
| `--color-9` | `--ice-color-primary-800` | 同上 |
| `--color-10` | `--ice-color-primary-900` | 同上 |
| `var(--v-theme-primary)`（admin） | `var(--ice-color-primary)` | 直接替换 |
| `rgb(var(--v-theme-primary))`（file-manager） | `var(--ice-color-primary)` | 旧值是 R,G,B 三元组，替换后不再需要 `rgb(...)` 包装 |
| `rgba(var(--v-theme-primary), N)` | `color-mix(in oklab, var(--ice-color-primary) <N*100>%, transparent)` 或就近的 `--ice-color-primary-0X` 透明度变量 | 透明度按场景挑选最贴近档位 |

> 透明度档位备选：`--ice-color-primary-01` ~ `--ice-color-primary-09` 已在 `packages/ui/src/styles/settings.scss` 的 `:root` 中定义为 10%~90% 透明度。

## 4. 迁移步骤（落盘顺序）

> 思路：先“增量替换”所有引用，再删除旧定义；中间分阶段跑构建保证不破坏 admin / file-manager 的视觉与构建。

### 阶段 A：admin 应用先行（小改动 + 跑通 build）

1. [apps/admin/src/layouts/MainLayout/style.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/layouts/MainLayout/style.scss)
   - 第 103 行 `background: var(--v-theme-primary);` → `background: var(--ice-color-primary);`
   - 第 224 行 `background: var(--color-6);` → `background: var(--ice-color-primary);`
2. [apps/admin/src/components/sourceViewer/style.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/components/sourceViewer/style.scss)
   - 第 25 行 `color: var(--v-theme-primary);` → `color: var(--ice-color-primary);`
3. [apps/admin/src/styles/common.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/common.scss)
   - 第 24 行注释中 `--v-color-bg-*` 表述 → 改为 `--ice-color-bg-*`
4. **执行 admin 构建作为第一次回归点**：`pnpm admin:build:test`（仅观察是否报错，不部署）

### 阶段 B：packages 引用替换

5. [packages/core/src/components/echarts/README.md](file:///Z:/notebook/apiTemp/frontApps/packages/core/src/components/echarts/README.md)
   - 第 47 行 `background: var(--v-color-bg-50);` → `background: var(--ice-color-bg-50);`
6. [packages/core/src/components/baseApp/index.tsx](file:///Z:/notebook/apiTemp/frontApps/packages/core/src/components/baseApp/index.tsx)
   - 第 29-34 行已注释的旧 `--color-N` 引用，统一替换为 `--ice-color-primary-*`，或直接删掉过时注释（建议删除以减少误导）
7. [packages/jsf/src/theme/default/widgets/array/index.tsx](file:///Z:/notebook/apiTemp/frontApps/packages/jsf/src/theme/default/widgets/array/index.tsx)
   - 第 202 行 `color: 'var(--color-4)'` → `color: 'var(--ice-color-primary-300)'`
8. [packages/decoration/src/components/decorationPage/new/components/left.scss](file:///Z:/notebook/apiTemp/frontApps/packages/decoration/src/components/decorationPage/new/components/left.scss)
   - 第 40、140 行 `border-color: var(--v-theme-primary);` → `border-color: var(--ice-color-primary);`
9. [packages/decoration/src/components/decorationPage/new/components/PageComponentWrapper/index.scss](file:///Z:/notebook/apiTemp/frontApps/packages/decoration/src/components/decorationPage/new/components/PageComponentWrapper/index.scss)
   - 第 9 行 同上

### 阶段 C：file-manager 替换（量较大，分组按目录走）

> 注意：file-manager 旧值是 `R, G, B` 三元组，替换时**去掉 `rgb()` / `rgba()` 包装**，并按映射表转为 ice 透明度档位或 `color-mix` 表达式。

10. [apps/file-manager/src/App.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/App.scss)
    - 删除：第 17、62 行 `--v-theme-primary: 25, 118, 210;` 与 `--v-theme-primary: 64, 150, 255;`（后续不再需要）
    - 第 25/70 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
    - 第 30/75 行 同上
    - 第 31 行 `rgba(var(--v-theme-primary), 0.15)` → `var(--ice-color-primary-02)`（取最接近 20%）
    - 第 35 行 `rgba(var(--v-theme-primary), 0.08)` → `var(--ice-color-primary-01)`
    - 第 76 行 `rgba(var(--v-theme-primary), 0.2)` → `var(--ice-color-primary-02)`
    - 第 80 行 `rgba(var(--v-theme-primary), 0.12)` → `var(--ice-color-primary-01)`
11. [apps/file-manager/src/components/FilePreviewVideoPlayer/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/FilePreviewVideoPlayer/index.scss)
    - 第 8/17 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
    - 第 9 行 `rgba(var(--v-theme-primary), 0.4)` → `var(--ice-color-primary-04)`
    - 第 18 行 `rgba(var(--v-theme-primary), 0.5)` → `var(--ice-color-primary-05)`
12. [apps/file-manager/src/components/GlassTabDropdown/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/GlassTabDropdown/index.scss)
    - 第 48 行 `rgba(var(--v-theme-primary), 0.12)` → `var(--ice-color-primary-01)`
13. [apps/file-manager/src/components/GlassTabDropdown/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/components/GlassTabDropdown/index.vue)
    - 第 94 行 同上（注意此处样式按规范应统一收敛到 `index.scss`，迁移过程中先按现状替换，后续可以再做整理）
14. [apps/file-manager/src/views/ApiDocs/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/ApiDocs/index.vue)
    - 第 604/622 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
15. [apps/file-manager/src/views/Calculator/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Calculator/index.scss)
    - 第 104 行 `rgba(var(--v-theme-primary), 0.08)` → `var(--ice-color-primary-01)`
16. [apps/file-manager/src/views/Countdown/index.sass](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Countdown/index.sass)
    - 第 10/15 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
17. [apps/file-manager/src/views/Countdown/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Countdown/index.vue)
    - 第 561/572 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
18. [apps/file-manager/src/views/FileSearch/components/FilePreviewPanel/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileSearch/components/FilePreviewPanel/index.scss)
    - 第 102 行 `rgba(var(--v-theme-primary), 0.12)` → `var(--ice-color-primary-01)`
19. [apps/file-manager/src/views/FileSearch/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileSearch/index.scss)
    - 第 100/156/212/605 行 `rgba(var(--v-theme-primary), 0.4)` → `var(--ice-color-primary-04)`
    - 第 395/466 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
20. [apps/file-manager/src/views/FileShare/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/FileShare/index.scss)
    - 第 39/58 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
21. [apps/file-manager/src/views/NetworkMock/index.vue](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/NetworkMock/index.vue)
    - 第 422/440 行 `rgb(var(--v-theme-primary))` → `var(--ice-color-primary)`
22. [apps/file-manager/src/views/Settings/components/RecycleBinConfigContent/index.scss](file:///Z:/notebook/apiTemp/frontApps/apps/file-manager/src/views/Settings/components/RecycleBinConfigContent/index.scss)
    - 第 26 行 `rgba(var(--v-theme-primary), 0.08)` → `var(--ice-color-primary-01)`
23. **执行第二次构建回归**：`pnpm file-manager:build`

### 阶段 D：UI 包宿主映射收敛

24. [packages/ui/src/styles/settings.scss](file:///Z:/notebook/apiTemp/frontApps/packages/ui/src/styles/settings.scss)
    - 第 102-113 行：`--ice-color-primary-50 ~ 950` 兜底 `var(--color-N)` → 改为基于已设的 `--ice-color-primary-500`/具体兜底色，移除 `var(--color-N, ...)` 兜底
    - 第 120-130 行：`--ice-color-bg-* : var(--v-color-bg-*)` → 删除整段（packages/styles/src/theme.scss 已经在 `[theme=...]` 中定义，宿主项目应用 packages/styles 即可）

> 注意：阶段 D 改的是 `@pkg/ui` 公共包，对所有引用方都有影响，必须配合后续所有 app 的 build 验证。

### 阶段 E：清理 admin 旧主题文件

25. [apps/admin/src/main.ts](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/main.ts)
    - 删除第 4 行 `import './styles/theme.scss'`
    - 不需要新增其它 import：admin 已经通过 [apps/admin/src/App.tsx](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/App.tsx) 第 5 行 `import '@pkg/styles'` 加载到 [packages/styles/index.ts](file:///Z:/notebook/apiTemp/frontApps/packages/styles/index.ts) 第 2 行的 `import './src/theme.scss'`
26. 删除 [apps/admin/src/styles/theme.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/styles/theme.scss)
27. **执行最终回归构建**：`pnpm admin:build:test` + `pnpm file-manager:build`

## 5. 验证清单

- [ ] `pnpm admin:build:test` 通过
- [ ] `pnpm file-manager:build` 通过
- [ ] grep 全仓库不再出现 `--v-color-bg-`、`var(--color-1)` ~ `var(--color-10)`、`--v-theme-primary`
- [ ] admin 浅色 / 深色主题肉眼检查正常（侧边栏选中色、按钮主色）
- [ ] file-manager 浅色 / 深色主题肉眼检查正常（FileSearch 高亮、网格选中态、视频播放器进度条）
- [ ] decoration 包：装修页面边框选中色仍为主色

## 6. 风险与回滚

- **风险点 1**：`var(--ice-color-primary-0X)` 与原 `rgba()` 的色值实现不同（一个用 `color-mix`，一个用 sRGB rgba）。在低版本浏览器（不支持 `color-mix`）下可能退化为透明。回滚方式：把替换后的 `var(--ice-color-primary-0X)` 临时改回 `color-mix(in oklab, var(--ice-color-primary) N%, transparent)`。
- **风险点 2**：阶段 D 的宿主映射收敛会影响 mini-app / 其它消费 `@pkg/ui` 的项目。建议在阶段 D 之前先全仓库 grep `--v-color-bg-` 与 `--color-6`，确认仅 admin 旧 theme 在使用后再清理。
- **风险点 3**：admin 旧 theme 中包含的 24 个 `primary-color` 主题（red、pink、purple…），新 `packages/styles/src/theme.scss` 的覆盖范围已经包含全部颜色（slate、gray、red、orange、…、rose），需要确认 admin 当前选用的 `primary-color` 在新体系中**也存在**。若有缺失，应在 `packages/styles/src/theme.scss` 中补齐，再删除旧 theme。
- **回滚策略**：每个阶段独立提交（建议 `style(admin/styles): switch to ice-color-* tokens`、`style(file-manager): switch to ice-color-* tokens`、`style(ui): drop legacy v-color-bg mapping`），出问题可按 commit 粒度回滚。

## 7. 提交规范建议

按阶段提交，示例：

```
style(admin/src/layouts,admin/src/components): replace --v-theme-primary and --color-6 with ice tokens
style(admin/src/styles): drop legacy theme.scss import
style(file-manager/src): replace --v-theme-primary with ice tokens
style(packages/ui/src/styles): drop legacy --v-color-bg mapping
chore(packages): clean up legacy --color-N references in baseApp/jsf/decoration
```
