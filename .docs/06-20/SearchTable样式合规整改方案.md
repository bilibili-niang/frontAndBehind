# SearchTable 组件样式合规性整改方案 v2

> 类型：design.md（含实施段落）— 同时承担设计与实施记录职责
> 范围：`@pkg/core/src/components/search-table/**`（含 `styles/`、`widgets/`、`plugins/`）
> 修订记录：v2 基于 v1 审查结论补全盘点遗漏、修正断言错误、新增子 Agent 并发协议
> 触发依据：用户审视 `.st-body` 左内边距时发现该组件大量违反 [skills/style-writing](../../skills/style-writing/SKILL.md) 与 [skills/css-variable-reference](../../skills/css-variable-reference/SKILL.md) 项目规则。

---

## 0. 子 Agent 并发协议（执行前必读）

为了支持 4 个子 Agent 并行修订，**必须遵守以下契约**避免文件冲突与命名漂移：

### 0.1 文件归属（互斥）

| Agent | 负责文件（互不交叉） |
|---|---|
| **A1**（结构样式） | `styles/style.scss`、`styles/filter.scss` |
| **A2**（外围样式） | `styles/pagination.scss`、`styles/expansionStyle.scss`、`styles/grid.scss`、`styles/table.scss` |
| **A3**（widget 样式） | `widgets/styles/cascader.scss / date-picker.scss / input.scss / select.scss / time-picker.scss`、`widgets/dynamic-range-picker/style.scss` |
| **A4**（TSX 行内样式） | `index.tsx`、`filter.tsx`、`plugins/multi-select.tsx`、`widgets/dynamic-range-picker/index.tsx` |

### 0.2 公共 class 命名约定（A1 与 A4 共用）

为避免 A4（删除行内样式）需要新增 class 时与 A1（写 SCSS）口径不一致，**所有新增 class 名提前在此约定**：

| 用途 | class 名 | 谁写 SCSS | 谁加到 JSX |
|---|---|---|---|
| 多选复选框放大 1.5 倍 | `.st-multiple-checkbox` | A1（追加到 `style.scss` 末尾） | A4（替换 `index.tsx#L525/L558` + `plugins/multi-select.tsx#L33/L60`） |
| useTableAction 行内对齐 | `.st-row-actions--align-left / --align-center / --align-right` | A1 | A4 替换 `index.tsx#L1072` |
| 表格地址列图标 | `.st-table-address-icon` | A1 | A4 替换 `index.tsx#L1173` |
| filter 警告字段 | `.st-filter-field-warning` | A1（追加到 `filter.scss` 末尾） | A4 替换 `filter.tsx#L164` |
| dynamic-range-picker 内联工具类 | 复用：`.st-nowrap` `.st-margin-left-sm` `.st-margin-x-sm` `.st-relative` | A3（追加到 `widgets/dynamic-range-picker/style.scss`） | A4 替换 `dynamic-range-picker/index.tsx` 5 处 |

> ⚠️ A4 在 JSX 中使用上述 class 即可，**不需要等 A1/A3 完成 SCSS**——SCSS 后写也不影响构建。

### 0.3 提交粒度

每个 Agent 完成后**单独 commit**（用户主导，子 Agent 不直接提交）。
- A1 commit：`refactor(search-table): 展开 styles 类名缩写并整改硬编码`
- A2 commit：`refactor(search-table): 整改 pagination/expansion/grid/table 硬编码`
- A3 commit：`refactor(search-table): 展开 widgets 类名缩写并整改硬编码`
- A4 commit：`refactor(search-table): 清除 TSX 行内样式`

---

## 1. 现状

### 1.1 文件清单（v2 修正：补全 widgets / plugins）

| 文件 | 角色 | 归属 Agent |
|---|---|---|
| [`search-table/index.tsx`](../../frontApps/packages/core/src/components/search-table/index.tsx) | SearchTable + useSearchTable + useTableAction + useTableLongText + useTableImages | A4 |
| [`search-table/filter.tsx`](../../frontApps/packages/core/src/components/search-table/filter.tsx) | Filter 容器 | A4 |
| [`search-table/table.tsx`](../../frontApps/packages/core/src/components/search-table/table.tsx) | 表格容器（无 inline style，可能无需改动） | — |
| [`search-table/plugins/multi-select.tsx`](../../frontApps/packages/core/src/components/search-table/plugins/multi-select.tsx) | 多选 plugin（**含 2 处行内 transform**） | A4 |
| [`styles/style.scss`](../../frontApps/packages/core/src/components/search-table/styles/style.scss) | 主样式（已部分整改） | A1 |
| [`styles/filter.scss`](../../frontApps/packages/core/src/components/search-table/styles/filter.scss) | Filter 区样式 | A1 |
| [`styles/grid.scss`](../../frontApps/packages/core/src/components/search-table/styles/grid.scss) | 栅格 | A2 |
| [`styles/pagination.scss`](../../frontApps/packages/core/src/components/search-table/styles/pagination.scss) | 分页 | A2 |
| [`styles/table.scss`](../../frontApps/packages/core/src/components/search-table/styles/table.scss) | 表格内部覆盖 | A2 |
| [`styles/expansionStyle.scss`](../../frontApps/packages/core/src/components/search-table/styles/expansionStyle.scss) | 多选扩展样式 | A2 |
| [`widgets/styles/cascader.scss`](../../frontApps/packages/core/src/components/search-table/widgets/styles/cascader.scss) | Cascader widget 样式（**含缩写**） | A3 |
| [`widgets/styles/date-picker.scss`](../../frontApps/packages/core/src/components/search-table/widgets/styles/date-picker.scss) | DatePicker widget（**含缩写**） | A3 |
| [`widgets/styles/input.scss`](../../frontApps/packages/core/src/components/search-table/widgets/styles/input.scss) | Input widget（**含缩写**） | A3 |
| [`widgets/styles/select.scss`](../../frontApps/packages/core/src/components/search-table/widgets/styles/select.scss) | Select widget（**含缩写**） | A3 |
| [`widgets/styles/time-picker.scss`](../../frontApps/packages/core/src/components/search-table/widgets/styles/time-picker.scss) | TimePicker widget（**含缩写**） | A3 |
| [`widgets/dynamic-range-picker/index.tsx`](../../frontApps/packages/core/src/components/search-table/widgets/dynamic-range-picker/index.tsx) | DynamicRangePicker（**含 5 处行内样式**） | A4 |
| [`widgets/dynamic-range-picker/style.scss`](../../frontApps/packages/core/src/components/search-table/widgets/dynamic-range-picker/style.scss) | DynamicRangePicker 样式（**含 `transition: all 0.3s`**） | A3 |

### 1.2 已发现的问题分类（v2 修正后）

| # | 违规类型 | 规则编号 | 严重度 | 实际位置（v2 经 grep 确认） |
|---|---|---|---|---|
| **A** | `&-xxx / &__xxx` 类名缩写 | 规则 10 | 高 | `style.scss` 5 处（L91/100/406/411/449）、`filter.scss` **12 处**（L18/27/36/55/66/96/104/137/138/139/193，含 antd 内部覆盖）、`widgets/styles/cascader.scss` 3 处（L9/27/33）、`date-picker.scss` 1 处（L5）、`input.scss` 2 处（L30/36）、`select.scss` 3 处（L11/18/27）、`time-picker.scss` 3 处（L7/8/9）。**总计 29 处。** |
| **B** | 行内样式 `style="..."` / `style={{}}` | 规则 8（零容忍） | 高 | `index.tsx` 7 处（L525/558/648-651/963/1048/1072/1173）、`filter.tsx` 3 处（L164/245-248/257）、`plugins/multi-select.tsx` 2 处（L33/L60）、`widgets/dynamic-range-picker/index.tsx` 5 处（L93/344/367/640/764）。**总计 17 处。** |
| **C** | 硬编码颜色 | 规则 1 | 中 | `table.scss` 2 处 `#00000078`（L254/L258），其余 SCSS 已基本无硬编码颜色 |
| **D** | 硬编码间距/字号/圆角 | 规则 1 | 中 | `filter.scss`、`pagination.scss`、`expansionStyle.scss`、`table.scss`、`widgets/styles/*` 普遍存在；`grid.scss` 仅 `100% / 24` 表达式无 px |
| **E** | `transition: all` | 规则 1 + 最佳实践 | 中 | `filter.scss:79`、`widgets/dynamic-range-picker/style.scss:77`。**总计 2 处。** |
| **F** | 嵌套层级未对齐 DOM 结构 | 规则 11 | 低-中 | 由 A 项整改自动同步达标 |
| **G** | 跨组件样式嵌套 | 规则 11 + AGENTS.md §6.4 | 低 | 极少；保留必要的作用域覆盖（`.#{$prefix}-modal` 嵌套）并加注释 |
| **H** | `.icon` 通用 class | 命名空间 | 低 | `style.scss .st-tool-btn .icon`，**保留并加注释**（详见 D2 决策） |

### 1.3 已完成（v1 工作成果）

`styles/style.scss` 中已完成（保留不动）：
- [x] 颜色硬编码 `#f8f9fb` → `var(--ice-color-bg-200)`
- [x] 间距 `4/5/6/8/10/12/16/18/20/24/40/48px` → `calc(var(--spacing) * N)`
- [x] 字号 `13/14/15px` → `var(--text-xs/sm)`
- [x] 圆角 `5/6px` → `var(--radius-md)`
- [x] 字重 `500/600/700` → `var(--font-weight-medium/semibold/bold)`
- [x] `transition: all` 显式列出
- [x] `.st-body` 左内边距按用户要求归零

### 1.4 v2 待完成

- [ ] **A 项**：29 处类名缩写展开
- [ ] **B 项**：17 处行内样式清除
- [ ] **C 项**：`table.scss` 2 处 `#00000078` 阴影改为 token 或保留并加注释（属于"阴影内黑色透明"惯例，建议保留并加注释）
- [ ] **D 项**：`filter.scss / pagination.scss / expansionStyle.scss / table.scss / widgets/styles/*` 硬编码全量整改
- [ ] **E 项**：2 处 `transition: all` 显式化

---

## 2. 改造方案

### 2.1 类名缩写整改（A 项 — Agent A1/A3 负责）

**原则**：所有 `&-xxx / &__xxx` 嵌套**展开为完整类名，平铺到顶层**（保持选择器优先级与原嵌套等价；嵌套保留会提高优先级，禁止）。仅伪类 / 伪元素保留 `&`。

#### style.scss 映射（A1）

| 原写法 | 完整类名 | DOM 关系 |
|---|---|---|
| `.st-toolbar { &-divider }` | `.st-toolbar-divider` | 在源码中**未发现 JSX 渲染**，建议 A1 直接删除该样式块（详见 §3.1） |
| `.st-toolbar { &-actions }` | `.st-toolbar-actions` | DOM 子级 [index.tsx#L662-663](../../frontApps/packages/core/src/components/search-table/index.tsx#L662-L663) |
| `.st-ellipsis-text { &-content }` | `.st-ellipsis-text-content` | DOM 子级 [index.tsx#L1105](../../frontApps/packages/core/src/components/search-table/index.tsx#L1105) |
| `.st-ellipsis-text { &-btn }` | `.st-ellipsis-text-btn` | DOM 子级 [index.tsx#L1107](../../frontApps/packages/core/src/components/search-table/index.tsx#L1107) |
| `.st-img-list { &__item }` | `.st-img-list__item` | DOM 子级 [index.tsx#L1141](../../frontApps/packages/core/src/components/search-table/index.tsx#L1141) |

#### filter.scss 映射（A1，含 antd 内部覆盖）

| 原写法 | 完整类名 | 来源 |
|---|---|---|
| `.st-filter { &-item }` | `.st-filter-item` | [filter.tsx#L243](../../frontApps/packages/core/src/components/search-table/filter.tsx#L243) |
| `.st-filter { &-search }` | `.st-filter-search` | [filter.tsx#L254](../../frontApps/packages/core/src/components/search-table/filter.tsx#L254) |
| `.st-filter { &-fold }` | `.st-filter-fold` | [filter.tsx#L267](../../frontApps/packages/core/src/components/search-table/filter.tsx#L267) |
| `.st-filter { &-fold-icon }` | `.st-filter-fold-icon` | [filter.tsx#L271](../../frontApps/packages/core/src/components/search-table/filter.tsx#L271) |
| `.st-filter { &-btn }` | `.st-filter-btn` | [filter.tsx#L256/L263](../../frontApps/packages/core/src/components/search-table/filter.tsx#L256) |
| `.st-size-condition { &__op-wrap / &__val-wrap }` | `.st-size-condition__op-wrap / .st-size-condition__val-wrap` | 内置 widget |
| `.ice-input-number { &-handler-wrap / &-handler / &-input-wrap / &-input }` | `.ice-input-number-handler-wrap / .ice-input-number-handler / .ice-input-number-input-wrap / .ice-input-number-input` | antd 内部子组件覆盖，**保持嵌套于 `.st-size-condition .ice-input-number {}` 内**（这是必要的作用域覆盖，否则会污染全局 InputNumber） |

#### widgets/styles/*.scss 映射（A3）

`widgets/styles/cascader.scss / date-picker.scss / input.scss / select.scss / time-picker.scss` 中的缩写大多形如：

```scss
.ice-cascader {
  &-prefix { ... }   /* → .ice-cascader-prefix */
  &-input { ... }
}
```

**这些是 ICE UI / antd 子组件内部类的样式覆盖**，整改时：
- ✅ 展开为完整类名（如 `.ice-cascader-prefix`）
- ✅ **保持嵌套于父级选择器内**（这是必要的作用域：避免在全局污染 ICE Cascader）
- ✅ 嵌套深度不超过 DOM 实际深度

### 2.2 行内样式清除（B 项 — Agent A4 负责）

#### `index.tsx`

| 行号 | 现写法 | 替换为 |
|---|---|---|
| L525 | `style="transform:scale(1.5)"` | `class="st-multiple-checkbox"` |
| L558 | `style="transform:scale(1.5)"` | `class="st-multiple-checkbox"` |
| L648-651 | `style={{ '--table-sticky-top': ..., maxWidth: ... }}` | **保留**（动态 CSS 变量 + 动态尺寸是合规例外）+ 添加 `/* exception: 动态 CSS 变量与 props 驱动尺寸，无法用 class 表达 */` 注释 |
| L963 | `style={index !== current.value ? 'display:none' : ''}` | `v-show={index === current.value}` |
| L1048 | `style="white-space:nowrap;"` | 直接移除（`.st-row-actions a` 已有 `white-space: nowrap`，重复） |
| L1072 | `style={{justifyContent: align}}` | `class={['st-row-actions', \`st-row-actions--align-${align}\`]}` |
| L1173 | `style="position:relative;top:2px;margin-right:4px;"` | `class="st-table-address-icon"` |

#### `filter.tsx`

| 行号 | 现写法 | 替换为 |
|---|---|---|
| L164 | `style="color: var(--ice-color-warning)"` | `class="st-filter-field-warning"` |
| L245-248 | `style={{ minWidth, maxWidth }}` | **保留**（props 驱动动态尺寸）+ 添加 `/* exception: props 驱动动态尺寸 */` 注释 |
| L257 | `<Icon name="search" style="vertical-align:middle;"/>` | 移除 style，在 `filter.scss` 内 `.st-filter-btn .ice-icon { vertical-align: middle; }` |

#### `plugins/multi-select.tsx`

| 行号 | 现写法 | 替换为 |
|---|---|---|
| L33 | `style="transform:scale(1.5)"` | `class="st-multiple-checkbox"` |
| L60 | `style="transform:scale(1.5)"` | `class="st-multiple-checkbox"` |

#### `widgets/dynamic-range-picker/index.tsx`

| 行号 | 现写法 | 替换为 |
|---|---|---|
| L93 | `<div style="white-space: nowrap;">` | `<div class="st-nowrap">` |
| L344 | `<div style="white-space: nowrap;">` | `<div class="st-nowrap">` |
| L367 | `<Button style="margin-left: 8px;">` | `<Button class="st-margin-left-sm">` |
| L640 | `<div ... style="position: relative;">` | 加 class `st-relative` 或并入既有类（`g_dynamic-range-picker__dynamic-controls` 增加 `position: relative`） |
| L764 | `<span style="margin: 0 8px;">` | `<span class="st-margin-x-sm">` |

> 工具类 `.st-nowrap / .st-margin-left-sm / .st-margin-x-sm / .st-relative` 由 A3 在 `widgets/dynamic-range-picker/style.scss` 末尾追加。

### 2.3 硬编码整改（D 项）

按 `style.scss` 已采用映射表全量迁移：`var(--spacing) * N` / `var(--text-xs/sm)` / `var(--radius-md)` / `var(--font-weight-*)`。

字号 13px 处理见决策 D1。

#### filter.scss（A1）

| 原值 | 替换 |
|---|---|
| `padding: 12px 20px 8px / 4px 10px 4px 0 / 4px 0 0 8px / 0 10px / 0 16px / 0 4px / 0 10px 0 2px` | `calc(var(--spacing) * N)` 组合 |
| `font-size: 12px / 13px` | 见 D1 |
| `border-radius: 6px` | `var(--radius-md)` |
| `transition: all 0.15s ease`（L79） | `transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease` |
| `gap: 8px / 4px / 6px` | `calc(var(--spacing) * 2 / 1 / 1.5)` |
| `1.5px solid` | 保留（边框宽度无对应 token） |
| `border-bottom-color: var(--ice-color-primary)` 等 | 保持不变 |
| `height: 28/32/34px` | 保留（组件实例尺寸） |
| `width: 25%/420px/60px/90px` | 保留（组件实例尺寸） |
| `padding-bottom: 7px` | 保留（视觉细节，无 token） |

#### pagination.scss（A2）

| 原值 | 替换 |
|---|---|
| `font-size: 13px` | 见 D1 |
| `border-radius: 6px`（5 处） | `var(--radius-md)` |
| `margin-left: 16px` | `calc(var(--spacing) * 4)` |
| `font-weight: 500/600` | `var(--font-weight-medium/semibold)` |
| `box-shadow: 0 0 0 3px var(--ice-color-primary-02)` | 保留（项目阴影 token 无 3px focus 等价物，可加注释） |
| `border-width: 1px / 1px solid` | 保留（边框宽度无 token） |

#### expansionStyle.scss（A2）

| 原值 | 替换 |
|---|---|
| `margin-top: 10px / margin-right: 8px / gap: 8px` | `calc(var(--spacing) * 2.5 / 2 / 2)` |
| `padding: 10px 20px` | `calc(var(--spacing) * 2.5) calc(var(--spacing) * 5)` |
| `font-size: 13px` | 见 D1 |
| `border-radius: 0` | 保留 |
| `1px solid` | 保留 |

#### table.scss（A2）

| 原值 | 替换 |
|---|---|
| `font-size: 15px`（L17） | `var(--text-sm)` |
| `1px solid var(--color-border-base)` | 保留（边框宽度无 token） |
| `box-shadow: inset 10px 0 8px -8px #00000078`（L254/L258） | **C 项**：`#00000078` 是阴影内黑色透明，无对应 token；保留并加注释 `/* shadow alpha：阴影内黑色透明，无项目 token */` |
| `transition: background 0.3s` | 保留（已显式列出属性，合规） |
| `max-height: 800px` | 保留（视口尺寸） |

#### widgets/styles/*.scss（A3）

| 原值 | 替换 |
|---|---|
| `line-height: 34px / height: 34px` | 保留（组件实例尺寸） |
| `font-size: 13px` | 见 D1 |
| `padding: 0 10px 0 2px` | `0 calc(var(--spacing) * 2.5) 0 calc(var(--spacing) * 0.5)` |
| `font-weight: 400` | `var(--font-weight-normal)`（如有此 token；否则保留 400 并加 TODO） |

### 2.4 嵌套层级与 DOM 对齐（F 项）

类名缩写整改（2.1）后自动达标。`.#{$prefix}-modal .st-header` 等"作用域覆盖"保留写法并加注释 `/* DOM 跨组件，主动作用域覆盖 */`。

### 2.5 命名空间审视（H 项）

`.st-tool-btn .icon` 中 `.icon` 太通用。**结论：保留并加注释**，理由：
- ICE UI Icon 渲染产物含 `.ice-icon` + `.icon-xxx` 双类，`.icon` 是其内部约定
- 重命名涉及 JSX 渲染产物核对，风险大于收益

---

## 3. 影响面与风险评估

### 3.1 类名缩写改写的风险

**编译产物 100% 等价 → 运行时无影响**（前提是平铺到顶层而非嵌套保留）。

⚠️ **`.st-toolbar-divider` 风险点**：grep 全文未发现 JSX 中渲染该类名。**建议 A1 直接删除该样式块**（如果担心删错，可保留但加 `/* TODO: 待确认是否还在使用 */` 注释）。

### 3.2 行内样式清除的风险

- `transform: scale(1.5)` → class：替换后 `:deep(.ice-checkbox)` 选择器需正确指向 ICE Checkbox 内部结构。**A4 完成后需手测多选页面**。
- `display:none` → `v-show`：行为完全等价，零风险。
- `--align-*` class：useTableAction `align: 'left'/'center'/'right'` 的 prop 类型不变，**调用方完全透明**，跨包零影响。
- 动态 CSS 变量与 props 驱动尺寸保留 + 注释：合规。

### 3.3 硬编码整改的风险

- `--spacing: 4px` 是 4px 基准，N 倍替换在不同 DPR 下与原 px 完全一致，**视觉零差**。
- 字号 token 替换见 D1。

### 3.4 跨工作区影响

- `@pkg/core` 被 admin / file-manager / mini-app 引用 → **所有引用方需要回归**
- 重点回归页：admin 的**菜单管理 / 角色管理 / 用户管理 / 权限列表**等典型 useSearchTable 列表页；file-manager 的文件列表页
- API 不变性：`useTableAction` 等 hook 的 prop 类型签名零改动 → **对调用方完全透明**

---

## 4. 决策点（需用户确认）

| # | 决策项 | 选项 | 推荐 | 备注 |
|---|---|---|---|---|
| **D1** | 字号 13px 替换 | A. `var(--text-sm)`（项目实际值需查 token，可能 14px） / B. 保留 13px，视为未覆盖 token / C. 为 token 表新增 `--text-13` | **B**（最稳） | v2 修订：先查 [skills/css-variable-reference](../../skills/css-variable-reference/SKILL.md) 确认 `--text-xs/--text-sm` 实际值再决策；本文档不再臆断 12px |
| **D2** | `.st-tool-btn .icon` 是否重命名 | A. 改名 / B. 保留 + 注释 | **B** | 影响范围小 |
| **D3** | `index.tsx#L648` 动态 style 是否保留 | A. 保留 + 注释 / B. 用其它机制 | **A** | 动态 CSS 变量 + props 驱动尺寸是合规例外 |
| **D4** | 整改是否分批 | A. 一次性 / B. 4 个 Agent 并发分文件 / C. 三批分提交 | **B**（v2 新方案） | 文件互斥，零冲突 |
| **D5** | `expansionStyle.scss / grid.scss / table.scss / widgets/*` 是否本次完成 | A. 全部 / B. 部分 | **A** | 避免遗留 |
| **D6** | `.st-toolbar-divider` 处理 | A. 直接删除 / B. 保留 + TODO 注释 | **B**（保守） | 待后续确认 |

---

## 5. 实施步骤（v2：4 Agent 并发）

### 5.1 派发流程图

```mermaid
flowchart LR
    Doc["📄 v2 文档<br/>（class 命名约定）"] --> A1["Agent A1<br/>style.scss<br/>filter.scss"]
    Doc --> A2["Agent A2<br/>pagination/expansion<br/>grid/table.scss"]
    Doc --> A3["Agent A3<br/>widgets/styles/*<br/>dynamic-range-picker.scss"]
    Doc --> A4["Agent A4<br/>index.tsx/filter.tsx<br/>plugins/multi-select.tsx<br/>dynamic-range-picker/index.tsx"]
    A1 --> Verify["🔍 自检<br/>grep + 视觉回归"]
    A2 --> Verify
    A3 --> Verify
    A4 --> Verify
    Verify --> Commit["📝 用户分 4 次 commit"]
    style Doc fill:#bbdefb,color:#0d47a1
    style A1 fill:#c8e6c9,color:#1a5e20
    style A2 fill:#c8e6c9,color:#1a5e20
    style A3 fill:#c8e6c9,color:#1a5e20
    style A4 fill:#c8e6c9,color:#1a5e20
    style Verify fill:#fff3e0,color:#e65100
```

### 5.2 子 Agent 任务清单

#### Agent A1：style.scss + filter.scss

**操作**：
1. `style.scss`：展开 5 处 `&-xxx/&__xxx`（L91/100/406/411/449）；处理 `.st-toolbar-divider`（按 D6 决策）；末尾追加 4 个公共 class（`.st-multiple-checkbox / .st-row-actions--align-left/center/right / .st-table-address-icon / .st-filter-field-warning（如放此处）`）
2. `filter.scss`：展开 12 处 `&-xxx/&__xxx`（L18/27/36/55/66/96/104/137/138/139/193）；硬编码全量替换；`transition: all` 显式化；追加 `.st-filter-btn .ice-icon { vertical-align: middle; }`

**自检**：
```powershell
rg -n '^\s*&[-_]' frontApps/packages/core/src/components/search-table/styles/style.scss
rg -n '^\s*&[-_]' frontApps/packages/core/src/components/search-table/styles/filter.scss
rg -n 'transition:\s*all' frontApps/packages/core/src/components/search-table/styles/filter.scss
```

#### Agent A2：pagination/expansionStyle/grid/table.scss

**操作**：
1. `pagination.scss`：硬编码间距/字号/圆角/字重整改；`#{$prefix}` 嵌套保留
2. `expansionStyle.scss`：硬编码整改
3. `grid.scss`：仅栅格表达式，无需改动（确认通过即可）
4. `table.scss`：`font-size: 15px` → `var(--text-sm)`；`#00000078` 加注释保留；其它视具体情况

**自检**：
```powershell
rg -n 'font-size:\s*\d+px' frontApps/packages/core/src/components/search-table/styles/pagination.scss
rg -n 'border-radius:\s*\d+px' frontApps/packages/core/src/components/search-table/styles/pagination.scss
rg -n 'font-size:\s*\d+px' frontApps/packages/core/src/components/search-table/styles/expansionStyle.scss
rg -n 'font-size:\s*\d+px' frontApps/packages/core/src/components/search-table/styles/table.scss
```

#### Agent A3：widgets/styles/* + dynamic-range-picker/style.scss

**操作**：
1. `cascader.scss`：3 处缩写展开（保持嵌套作用域）
2. `date-picker.scss`：1 处缩写展开
3. `input.scss`：2 处缩写展开
4. `select.scss`：3 处缩写展开
5. `time-picker.scss`：3 处缩写展开 + 字号/间距整改
6. `dynamic-range-picker/style.scss`：`transition: all 0.3s` 显式化；末尾追加 4 个工具类 `.st-nowrap / .st-margin-left-sm / .st-margin-x-sm / .st-relative`

**自检**：
```powershell
rg -n '^\s*&[-_]' frontApps/packages/core/src/components/search-table/widgets/
rg -n 'transition:\s*all' frontApps/packages/core/src/components/search-table/widgets/
```

#### Agent A4：TSX 行内样式清除

**操作**：
1. `index.tsx`：替换 7 处行内样式（按 §2.2 表）
2. `filter.tsx`：替换 3 处
3. `plugins/multi-select.tsx`：替换 2 处
4. `widgets/dynamic-range-picker/index.tsx`：替换 5 处

**自检**：
```powershell
rg -n 'style="' frontApps/packages/core/src/components/search-table/
rg -n 'style=\{' frontApps/packages/core/src/components/search-table/
# 应仅剩 index.tsx#L648 和 filter.tsx#L245 两处（带 exception 注释）
```

### 5.3 整体验证

```powershell
# 1. 类名缩写：仅伪类伪元素
rg -n '^\s*&[^:]' frontApps/packages/core/src/components/search-table/

# 2. 行内样式：仅 2 处例外
rg -n 'style=' frontApps/packages/core/src/components/search-table/

# 3. transition: all：0 命中
rg -n 'transition:\s*all' frontApps/packages/core/src/components/search-table/

# 4. 错误透明度
rg -n 'rgba\(\s*var\(--' frontApps/packages/core/src/components/search-table/

# 5. 硬编码颜色（非 #00000078 阴影例外）
rg -n '#[0-9a-fA-F]{3,6}\b' frontApps/packages/core/src/components/search-table/styles/

# 6. 硬编码字号 / 圆角 / 边框影子
rg -n 'font-size:\s*\d+px' frontApps/packages/core/src/components/search-table/
rg -n 'border-radius:\s*\d+px' frontApps/packages/core/src/components/search-table/
rg -n 'border:\s*\d+px' frontApps/packages/core/src/components/search-table/styles/
rg -n 'box-shadow:.*#[0-9a-fA-F]' frontApps/packages/core/src/components/search-table/styles/
```

**人工回归**：
- admin / file-manager 至少 3 个典型 useSearchTable 页面（菜单 / 角色 / 用户 / 权限）
- DynamicRangePicker 调试（动态范围选择器）
- 多选场景（multiple checkbox 缩放正确）
- TabSearchTable v-show 切换
- useTableAction align: left/center/right 三种排布

---

## 6. 验收标准

- [ ] §5.3 自检命令 1-4 全部 0 命中（除已知例外）
- [ ] §5.3 自检命令 5-6 仅剩"组件实例固定尺寸 / 阴影 alpha"等已注释例外
- [ ] admin / file-manager 至少 3 个 useSearchTable 页面回归无视觉/交互差异
- [ ] TS 与 SCSS 诊断 0 错误
- [ ] 4 个 Agent 各自的自检通过
- [ ] 完成 4 次 commit（按文件维度切分）

---

## 7. 不在本次范围

- ❌ `useSearchTable` 业务逻辑改动（请求 / 排序 / 分页机制）
- ❌ 新增 `--text-13` / `--my-xxx` 等变量令牌
- ❌ ICE UI 组件库内部样式改动
- ❌ JSX 结构调整（仅 class / style 替换）

---

## 8. 参考

- 项目规则：[skills/style-writing/SKILL.md](../../skills/style-writing/SKILL.md)
- 变量速查：[skills/css-variable-reference/SKILL.md](../../skills/css-variable-reference/SKILL.md)
- 文档规范：[skills/docs-convention/SKILL.md](../../skills/docs-convention/SKILL.md)
- 项目权威：[AGENTS.md](../../AGENTS.md)

