---
name: style-writing
description: SCSS/CSS 书写规范。Invoke when 编写 .scss/.css、涉及颜色/阴影/圆角/间距时。禁硬编码与跨包 SCSS 互引，统一 CSS 变量 + color-mix()，禁 & 缩写类名，前缀 ice-；变量值查 css-variable-reference。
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

- AGENTS.md §7.3（样式约束，含 CSS 变量强约束）
- `skills/css-variable-reference`（已定义变量清单与禁止项）
- `frontApps/packages/ui/src/styles/settings.scss`（变量定义）

## 强约束（Must Follow）

### 1. 严禁硬编码

| 类型 | 禁止写法 | 推荐 |
|------|---------|------|
| 颜色 | `#1677ff` / `rgb(...)` / `rgba(...)` | `var(--ice-color-primary)` |
| 阴影 | `box-shadow: 0 2px 8px #0000001a` | `box-shadow: var(--ui-shadow-soft)` |
| 圆角 | `border-radius: 8px` | `border-radius: var(--radius-lg)` |
| 间距 | `padding: 16px` | 用 `--spacing` 倍数或 CSS 变量 |
| 字号 | `font-size: 14px` | `font-size: var(--text-sm)` |

**例外**：纯 `#fff` / `#000`（实际项目中也建议改用 `--ui-bg` / `--color-text-base`）。

### 2. 变量体系

统一使用项目已定义的 CSS 变量体系（`--ice-color-*` / `--color-text-*` / `--ui-shadow-*` / `--radius-*` / `--text-*` 等），完整清单见 `css-variable-reference`。

```scss
.ice-component {
  background: var(--ice-color-bg-300);
  color: var(--color-text-base);
  border: 1px solid var(--color-border-base);
}
```

**禁止引用全仓无定义的幽灵变量**：`--doodle-*`、`--ui-glass-*`、`--ease-out`、`--default-transition-duration`、`--blur-*`、`--tw-*`。动效一律用 `--interaction-transition` / `--interaction-easing`（或 `--interaction-transition-fast`）。

### 3. 禁止 `--tw-*`

Tailwind 内部变量，**禁止**业务代码引用。

> 规则 4（自创变量名与 `color-mix`）详见文末 `references/rules-detail.md`。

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

> 规则 8（禁止行内样式与运行时动态值例外）详见文末 `references/rules-detail.md`。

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

> 规则 10–11（禁 `&` 缩写、嵌套遵循 DOM）详见文末 `references/rules-detail.md`。

### 12. 样式代码格式化

**编写或修改 SCSS/CSS 后，必须格式化样式代码**：

- 使用项目配置的格式化工具（如 Prettier + stylelint）对样式文件进行格式化
- 确保缩进、空格、换行、属性顺序等符合项目规范
- 格式化后再提交，避免样式文件出现格式混乱

## Checklist

- [ ] 颜色全部用 `var(--xxx)`
- [ ] **透明度用 `color-mix(in srgb, var(--xxx) N%, transparent)`，不用 `rgba(var(--xxx), α)`**
- [ ] 阴影/圆角/间距 全部 CSS 变量
- [ ] 无 `--tw-*` 及幽灵变量（`--doodle-*` / `--ui-glass-*` / `--ease-out` / `--default-transition-duration` / `--blur-*`）引用
- [ ] 无自创变量名（组件级语义化别名除外，值必须引用已有变量）
- [ ] 跨包场景用 `var(--xxx)` 而非 `$xxx`
- [ ] 前缀 `ice-`
- [ ] 主题自适应（用 CSS 变量，不写 `[theme='dark']`）
- [ ] **零行内样式**：无 `style={{}}`、`bodyStyle`、`listStyle` 等组件 API 样式属性（运行时动态值经 CSS 变量注入除外）
- [ ] **禁止类名缩写**：不使用 `&__xxx` / `&-xxx` / `&_xxx` / `&--xxx`，类名一律完整书写
- [ ] **嵌套遵循 DOM**：SCSS 嵌套层级与 DOM 嵌套一致，不跨层、不借嵌套做命名空间

---

## 详细参考（references/）

- [rules-detail.md](references/rules-detail.md)：自创变量名与 color-mix 详规、禁止行内样式详规与例外、类名缩写与嵌套层级详规
- [patterns.md](references/patterns.md)：常用模式速查
- [checks-and-examples.md](references/checks-and-examples.md)：自检命令、真实范例与常见错误
