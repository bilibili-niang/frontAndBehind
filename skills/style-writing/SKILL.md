---
name: style-writing
description: SCSS/CSS 样式书写规范。Invoke when 编写 .scss/.css 文件. 规则: 严禁硬编码颜色/阴影/圆角/间距,必须用 CSS 变量;严禁混用 Sass 变量与 CSS 变量;严禁跨包 SCSS 引用;prefix 命名空间 ice-。详细变量值参见 css-variable-reference。
---

# style-writing（样式书写规范）

## When to use

- 编写任何 .scss / .css 文件
- 改 antd 组件样式覆盖
- 改 UI 组件包 `@pkg/ui` 内部样式

## When NOT to use

- 查具体变量值（用 `css-variable-reference`）
- 设计系统本身改动（不在本 skill 范围）

## Source of truth

- AGENTS.md §6.5（CSS 变量强约束）
- `skills/css-variable-reference`（变量清单）
- `packages/ui/src/styles/settings.scss`（变量定义）

## 强约束（Must Follow）

### 1. 严禁硬编码

| 类型 | 禁止写法 | 推荐 |
|------|---------|------|
| 颜色 | `#1677ff` / `rgb(...)` / `rgba(...)` | `var(--ice-color-primary)` |
| 阴影 | `box-shadow: 0 2px 8px #0000001a` | `box-shadow: var(--ui-glass-shadow)` |
| 圆角 | `border-radius: 8px` | `border-radius: var(--radius-lg)` |
| 间距 | `padding: 16px` | 用 `--spacing` 倍数或 CSS 变量 |
| 字号 | `font-size: 14px` | `font-size: var(--text-sm)` |

**例外**：纯 `#fff` / `#000`（实际项目中也建议改用 `--ui-bg` / `--color-text-base`）。

### 2. 优先 `--ice-color-*`

`--ice-color-*` 是项目主变量体系：

```scss
.ice-component {
  background: var(--ice-color-bg-300);
  color: var(--color-text-base);
  border: 1px solid var(--color-border-base);
}
```

### 3. 禁止 `--tw-*`

Tailwind 内部变量，**禁止**业务代码引用。

### 4. 禁止自创变量名

```scss
// ❌
--my-custom-color: #fafafa;

// ✅ 改用已有设计令牌
background: var(--ice-color-bg-200);
```

### 5. Sass 变量 vs CSS 变量

- **CSS 变量** (`var(--xxx)`)：运行时解析，**支持主题切换和覆盖**
- **Sass 变量** (`$xxx`)：编译时替换，**仅** `additionalData` 注入范围内可用
- **跨包 SCSS** 中 `$xxx` 可能不可用（注入链路问题）→ **优先** `var(--xxx)`
- 遇到 `Undefined variable` 编译错误 → 替换为具体值或 `var()`

### 6. 跨包 SCSS 严禁引用

- **禁止** 从 `@pkg/ui/src/styles/...` 路径直接 import
- 公共 SCSS 变量通过 `@pkg/styles/src/variables/index.scss` 暴露

### 7. 前缀命名空间

- ICE UI 组件库 CSS 前缀：`ice-`
- 例：`.ice-modal`、`.ice-btn`、`.ice-table`
- 业务页面私有组件也可加 `ice-` 前缀

### 8. 禁止行内样式（零容忍）

**TSX / Vue 模板中禁止任何形式的行内样式**：

| 类型 | 禁止写法 | 替代方式 |
|------|---------|---------|
| DOM 属性 | `style="..."`、`:style`、`style={{...}}` | `class` + `.scss` |
| 组件 API | `bodyStyle`、`listStyle`、`labelStyle` 等 | `class` + `:deep()` |
| 动态样式 | `:style="{ color: active ? 'red' : '' }"` | `.active { color: ... }` class 切换 |

**正确示例**：
```tsx
// ✅ Card 用 class + :deep() 控制
<Card class="my-card">
// .scss: .my-card { :deep(.ice-card-body) { padding: 16px; } }

// ✅ Transfer 用 :deep() 控制内部列表尺寸
<Transfer class="my-transfer">
// .scss: .my-transfer { :deep(.ice-transfer-list) { height: 400px; } }
```

**错误示例**：
```tsx
// ❌ bodyStyle 是行内样式的一种形式
<Card bodyStyle={{ padding: '16px' }}>
// ❌ listStyle 同理
<Transfer listStyle={{ width: '100%', height: '400px' }}>
```

### 9. 浅色/深色主题自适应

```scss
// ✅ 用 CSS 变量自动跟随主题
.ice-component {
  background: var(--ice-color-bg-300);
  color: var(--color-text-base);
}

// ❌ 手动写 [theme='dark'] 切换
[theme='dark'] .ice-component {
  background: #1f1f1f;
}
```

### 10. 禁止使用 `&` 嵌套生成类名

**禁止使用 SCSS 的 `&` 嵌套来生成 BEM 类名，必须写完整的类名**：

| 禁止的写法 | 正确写法 |
|------------|----------|
| `&__inner { ... }` | `.main-topbar__inner { ... }` |
| `&-item { ... }` | `.nav-item { ... }` |
| `&__item { ... }` | `.menu__item { ... }` |
| `&:hover { ... }` | `.button:hover { ... }`（伪类除外，伪类允许用 `&`） |

**原因**：完整类名便于全局搜索（Ctrl+F / Cmd+F），在排查样式问题时能快速定位，避免嵌套层级过深导致上下文丢失。

**示例**：
```scss
// ❌ 使用 & 嵌套生成类名
.main-topbar {
  display: flex;

  &__inner {
    max-width: 1400px;
  }

  &-btn {
    width: 36px;
  }
}

// ✅ 完整类名
.main-topbar {
  display: flex;
}

.main-topbar__inner {
  max-width: 1400px;
}

.main-topbar-btn {
  width: 36px;
}
```

**例外**：伪类选择器（`:hover`、`:focus`、`:active`、`:first-child` 等）和伪元素（`::before`、`::after`）允许使用 `&`。

### 11. 样式代码格式化

**编写或修改 SCSS/CSS 后，必须格式化样式代码**：

- 使用项目配置的格式化工具（如 Prettier + stylelint）对样式文件进行格式化
- 确保缩进、空格、换行、属性顺序等符合项目规范
- 格式化后再提交，避免样式文件出现格式混乱

## 常用模式速查

### 卡片
```scss
.ice-card {
  background: var(--ice-color-bg-300);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-lg);
  box-shadow: var(--ui-glass-shadow);
  transition: box-shadow 0.2s var(--ease-out);

  &:hover {
    box-shadow: var(--ui-glass-shadow-hover);
  }
}
```

### 按钮
```scss
.ice-btn-primary {
  background: var(--ice-color-primary);
  color: #fff;
  border-radius: var(--radius-md);

  &:hover { background: var(--ice-color-primary-600); }
  &:active { background: var(--ice-color-primary-700); }
}
```

### 输入框
```scss
.ice-input {
  background: var(--ui-bg);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  color: var(--color-text-base);
  font-size: var(--text-sm);

  &::placeholder { color: var(--color-text-secondary); }
  &:focus { border-color: var(--ice-color-primary); }
  &:disabled {
    color: var(--color-text-disabled);
    background: var(--ice-color-bg-100);
  }
}
```

### 表格行
```scss.ice-table-row {
  border-bottom: 1px solid var(--color-border-split);
  color: var(--color-text-base);

  &:hover { background: var(--ui-bg-hover); }
}
```

## 自检命令

```bash
# 硬编码 hex 颜色
rg -n '#[0-9a-fA-F]{3,6}\b' admin/apps admin/packages

# 硬编码 rgba/rgb
rg -n 'rgba?\(\s*\d' admin/apps admin/packages

# box-shadow 硬编码
rg -n 'box-shadow:\s*[\d]' admin/apps admin/packages

# border-radius 硬编码（应 var(--radius-*)）
rg -n 'border-radius:\s*\d+px' admin/apps admin/packages

# 禁止的 tw-* 引用
rg -n 'var\(--tw-' admin/apps admin/packages

# 自创变量名
rg -n -- '--my-|--custom-|--app-' admin/apps admin/packages
```

## Checklist

- [ ] 颜色全部用 `var(--xxx)`
- [ ] 阴影/圆角/间距 全部 CSS 变量
- [ ] 优先 `--ice-color-*`
- [ ] 无 `--tw-*` 引用
- [ ] 无自创变量名
- [ ] 跨包场景用 `var(--xxx)` 而非 `$xxx`
- [ ] 前缀 `ice-`
- [ ] 主题自适应（用 CSS 变量，不写 `[theme='dark']`）
- [ ] **零行内样式**：无 `style={{}}`、`bodyStyle`、`listStyle` 等组件 API 样式属性
- [ ] **禁止 `&` 生成类名**：使用完整类名 `.main-topbar__inner`，不用 `&__inner`

## 真实范例

### ✅ 好例
- [packages/ui/src/components/menu/index.scss](file:///r:/frontAndBehind/frontApps/packages/ui/src/components/menu/index.scss) — CSS 变量选中态
- [packages/ui/src/styles/settings.scss](file:///r:/frontAndBehind/frontApps/packages/ui/src/styles/settings.scss) — 变量定义

### ❌ 反例

```scss
// ❌ 硬编码颜色
.btn { color: #1677ff; }
.btn { background: rgba(0, 0, 0, 0.5); }

// ❌ 硬编码阴影
.card { box-shadow: 0 2px 8px #0000001a; }

// ❌ 硬编码圆角
.btn { border-radius: 8px; }

// ❌ 自创变量
.my-color { --my-color: #fafafa; }
```

## 常见错误

| 错误 | 修复 |
|------|------|
| 硬编码颜色 | 改 CSS 变量 |
| 自创 `--my-color` | 找已有 `--ice-color-*` |
| `box-shadow: 0 2px 8px #000` | 改 `var(--ui-glass-shadow)` |
| 跨包 `@import '@pkg/ui/src/styles/...'` | 改 `@pkg/styles` |
| 用 `h()` 渲染 DOM + 内联样式 | 改 TSX + class |
