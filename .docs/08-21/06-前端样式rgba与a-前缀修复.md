# UI-001/002/003 前端样式 P0 修复

| 项 | 值 |
|----|----|
| 编号 | UI-001 + UI-002 + UI-003（合并文档）|
| 类型 | fix（样式 / 主题一致性）|
| 优先级 | **P0** |
| 模块 | frontApps（前端）|
| 上游 | `pending-user-clarifications.md` + `project-p0-issues.md` §"前端样式 P0" |

---

## 1. 目标

修复 3 类样式 P0：

| 子项 | 目标 | 文件数 | 工作量 |
|------|------|--------|--------|
| UI-001 `rgba(var(--v-theme-xxx), α)` 11 处失效 | 改用 `color-mix(in srgb, var(--ice-color-*) X%, transparent)` 或 `--ice-color-*` 阶梯 | 4 SCSS | 0.5 人时 |
| UI-002 file-manager `<a-*>` 261 处直引 | 全局注册 `ice-*` 组件（保留 antd 原生）+ 模板前缀替换 | 31 文件 + main.ts | 4 人时 |
| UI-003 admin/share 5 个 SCSS 死代码 | 删除 `__list/__item/__meta/__content/__empty` 等不被引用的样式 | 5 SCSS + 5 tsx import | 1 人时 |

## 2. 不做（明确剔除）

- ❌ 不改业务逻辑（仅样式与组件前缀）
- ❌ 不引入第三方 UI 库
- ❌ 不动 AGENTS.md §6.1 既有规则
- ❌ 不迁移到 Vue 3 Composition API（任务不含）
- ❌ 不动 mini-app（小程序，不在范围）

---

## UI-001 `rgba(var(--v-theme-xxx), α)` 11 处失效

### 1. 根因

`--v-theme-primary` / `--v-theme-on-surface` 是 **Vuetify3 运行时 CSS 变量**，注入的是 `"r g b"`（空格分隔），不是 `"r,g,b"`（逗号）。`rgba(var(--v-theme-primary), 0.08)` 整条颜色解析为无效值，浏览器退回透明/默认色。

### 2. 替换策略

| α 值 | 推荐写法 |
|------|----------|
| 主色 + 标准阶梯 α（0.1/0.2/...0.9） | `var(--ice-color-primary-01..09)` |
| 主色 + 非标准 α | `color-mix(in srgb, var(--ice-color-primary-500) X%, transparent)` |
| 文字 α=0.38 | `var(--color-text-disabled)` |
| 文字 α=0.5 | `var(--color-text-tertiary)` |
| 文字 α=0.6/0.7 | `var(--color-text-secondary)` |
| 文字 α=0.87 | `var(--color-text-base)` |
| 表面 α=0.03/0.05 | `var(--ice-color-bg-300)` |

### 3. 改动清单（11 处，4 个文件）

| # | 文件:行号 | 原代码 | 替换为 |
|---|-----------|--------|--------|
| 1 | `apps/admin/src/components/HoverMenu/index.scss:89` | `background: rgba(var(--v-theme-primary), 0.08);` | `background: var(--ice-color-primary-01);` |
| 2 | `apps/admin/src/components/HoverMenu/index.scss:93` | `background: rgba(var(--v-theme-primary), 0.12);` | `background: color-mix(in srgb, var(--ice-color-primary-500) 12%, transparent);` |
| 3 | `apps/admin/src/components/HoverMenu/index.scss:115` | `background: rgba(var(--v-theme-primary), 0.1);` | `background: var(--ice-color-primary-01);` |
| 4 | `apps/admin/src/components/HoverMenu/index.scss:136` | `color: rgba(var(--v-theme-on-surface), 0.5);` | `color: var(--color-text-tertiary);` |
| 5 | `apps/admin/src/components/LottieAnimation/index.scss:12` | `background: rgba(var(--v-theme-on-surface), 0.05);` | `background: var(--ice-color-bg-300);` |
| 6 | `apps/admin/src/components/LottieAnimation/index.scss:14` | `color: rgba(var(--v-theme-on-surface), 0.38);` | `color: var(--color-text-disabled);` |
| 7 | `apps/admin/src/views/error/403/index.scss:29` | `color: rgba(var(--v-theme-on-surface), 0.7);` | `color: var(--color-text-secondary);` |
| 8 | `apps/admin/src/views/test/lottie/index.scss:20` | `color: rgba(var(--v-theme-on-surface), 0.6);` | `color: var(--color-text-secondary);` |
| 9 | `apps/admin/src/views/test/lottie/index.scss:41` | `background: rgba(var(--v-theme-on-surface), 0.03);` | `background: var(--ice-color-bg-300);` |
| 10 | `apps/admin/src/views/test/lottie/index.scss:52` | `color: rgba(var(--v-theme-on-surface), 0.38);` | `color: var(--color-text-disabled);` |
| 11 | `apps/admin/src/views/test/lottie/index.scss:73` | `background: rgba(var(--v-theme-on-surface), 0.03);` | `background: var(--ice-color-bg-300);` |

### 4. 验收

- [ ] 浏览器 DevTools 搜索 `rgba(var(--` 在 `apps/admin/src` 下命中 0
- [ ] HoverMenu 8 种主色 + 亮/暗下 hover/active/icon 背景色均按 α 阶梯显色
- [ ] 暗色主题下 Lottie 占位符背景与文字不"消失"

---

## UI-002 file-manager `<a-*>` 261 处 → `<ice-*>` 全局注册

### 1. 根因

file-manager 模板里直接用 `<a-dropdown>` `<a-menu>` `<a-tabs>` 等，**绕过 `@pkg/ui` 设计令牌注入**（popupClassName/overlayClassName）。`ConfigProvider prefixCls="ice"` 注入失效。

### 2. 策略（最小行为变更）

不改组件库、不改业务逻辑，**仅改前缀 + 全局注册**：

#### 2.1 在 `apps/file-manager/src/main.ts` 增加全局注册

```typescript
import * as antd from 'ant-design-vue'

const ICE_PREFIX = 'ice'
const ICE_COMPONENTS = [
  'Dropdown', 'Menu', 'MenuItem', 'Tabs', 'TabPane', 'Modal',
  'Input', 'InputPassword', 'InputNumber', 'InputGroup',
  'Select', 'SelectOption', 'Form', 'FormItem',
  'Table', 'TableColumn', 'Card', 'Row', 'Col',
  'Alert', 'List', 'ListItem', 'Tag', 'Spin',
  'Radio', 'Divider', 'Collapse', 'Space', 'Upload',
  'Switch', 'Result', 'Progress', 'Tooltip', 'Popover',
  'Empty', 'Step', 'Steps'
]

ICE_COMPONENTS.forEach(name => {
  const Comp = (antd as any)[name]
  if (Comp) {
    app.component(`${ICE_PREFIX}${name}`, Comp)
  }
})
```

#### 2.2 全量 sed 替换模板前缀

对 31 个 `apps/file-manager/src/` 下文件执行：

```bash
# 替换 <a-xxx> → <ice-xxx>
find apps/file-manager/src -type f \( -name "*.vue" -o -name "*.tsx" \) \
  -exec sed -i 's/<a-\([a-zA-Z][a-zA-Z]*\)/<ice-\1/g; s/<\/a-\([a-zA-Z][a-zA-Z]*\)/<\/ice-\1/g' {} \;
```

#### 2.3 不替换的属性

- 保留所有 `:value` / `v-model` / `@click` 等 props/event 不变
- 不替换 `class="ant-..."` 字符串（如有 ant-* 类名，需手动改 ice-*，本次不动）
- 不替换 import 语句（antd 已通过 ESM tree-shaking 全量注册）

### 3. 改动清单

| 文件 | 类型 |
|------|------|
| `apps/file-manager/src/main.ts` | 改：加全局注册 |
| `apps/file-manager/src/views/**/*.vue` × 24 | sed：前缀 |
| `apps/file-manager/src/views/**/*.tsx` × 2 | sed：前缀 |
| `apps/file-manager/src/components/**/*.vue` × 4 | sed：前缀 |
| `apps/file-manager/src/components/**/*.tsx` × 1 | sed：前缀 |

### 4. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| sed 误替换（如匹配到 `<address>` 之类）| 极低 | 编译失败 | 仅匹配 `<a-[a-zA-Z]`，且 antd 组件都是 CamelCase |
| props 兼容性 bug | 低 | 页面崩 | 主代理 file-manager dev 启动后人工抽样 5 个页面 |
| 主题切换失效 | 中 | 弹层玻璃壳失效 | dev 启动后人工验证 popupClassName |

### 5. 验收

- [ ] DevTools 搜索 `<a-` 在 `apps/file-manager/src` 模板中命中 0
- [ ] 全局组件注册表新增的 ice-* 组件命中数 ≥ 替换数
- [ ] `pnpm -C apps/file-manager fileManagerFront:typecheck` 通过
- [ ] `pnpm -C apps/file-manager fileManagerFront:dev` 启动正常
- [ ] `DevToolsButton` / `AppLayout` / `GlassTabDropdown` 三个核心布局组件视觉无回归

---

## UI-003 admin/share 5 个 SCSS 清理

### 1. 现状

5 个页面的 `.tsx` 已迁移到 `useSearchTable` 的 `<Table/>`，但 `index.scss` 仍是旧版手写 `<table>` 样式：
- list/category/tag 的 `__table/__pagination` 与 `.ant-table` 命名空间不匹配（约 98 行死代码）
- comment 的 5 个 `__list/__item/__meta/__content/__empty` 全部不被 `.tsx` 引用（48 行死代码）
- report 的 `__table/__pagination` 完全不被引用（47 行死代码）

### 2. 策略

#### 2.1 comment（最严重，SCSS 100% 死代码）

**整文件删除** `apps/admin/src/views/admin/share/comment/index.scss`，同步删 `.tsx` 顶部 `import './index.scss'`。

#### 2.2 list/category/tag（部分死代码）

保留 `.tsx` 引用的 `__header` 等结构样式，删除 `__table/__pagination` 死代码块。

#### 2.3 report（SCSS 100% 死代码）

整文件删除 `apps/admin/src/views/admin/share/report/index.scss`，同步删 `.tsx` import。

### 3. 改动清单

| 文件 | 改动 |
|------|------|
| `apps/admin/src/views/admin/share/comment/index.scss` | 删除整文件 |
| `apps/admin/src/views/admin/share/comment/index.tsx` | 删除 `import './index.scss'` |
| `apps/admin/src/views/admin/share/report/index.scss` | 删除整文件 |
| `apps/admin/src/views/admin/share/report/index.tsx` | 删除 `import './index.scss'` |
| `apps/admin/src/views/admin/share/list/index.scss` | 删除 `__table/__pagination` 死代码块 |
| `apps/admin/src/views/admin/share/category/index.scss` | 删除 `__table/__pagination` 死代码块 |
| `apps/admin/src/views/admin/share/tag/index.scss` | 删除 `__table/__pagination` 死代码块 |

### 4. 验收

- [ ] 五个页面 DevTools Elements 命中预期的 `useSearchTable` 默认表格样式
- [ ] 搜索/筛选/分页功能不受影响
- [ ] `pnpm -C frontApps/admin adminFront:typecheck` 通过
- [ ] `pnpm -C frontApps/admin adminFront:lint` 通过

---

## 总验收

- [ ] 三个子项全部 typecheck/lint 通过
- [ ] file-manager + admin 关键页面视觉无回归
- [ ] admin/share 五页面视觉无回归
- [ ] `pnpm -C frontApps/admin adminFront:dev` 启动正常
- [ ] `pnpm -C apps/file-manager fileManagerFront:dev` 启动正常

---

> 文档结束。