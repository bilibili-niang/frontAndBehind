# style-writing — checks-and-examples.md

<!-- 自检命令 -->

## 自检命令

```bash
# 硬编码 hex 颜色
rg -n '#[0-9a-fA-F]{3,6}\b' frontApps/apps frontApps/packages

# 硬编码 rgba/rgb
rg -n 'rgba?\(\s*\d' frontApps/apps frontApps/packages

# box-shadow 硬编码
rg -n 'box-shadow:\s*[\d]' frontApps/apps frontApps/packages

# 错误的 rgba(var(--xxx), α) 写法（必须改 color-mix）
rg -n 'rgba\(\s*var\(--' frontApps/apps frontApps/packages

# border-radius 硬编码（应 var(--radius-*)）
rg -n 'border-radius:\s*\d+px' frontApps/apps frontApps/packages

# 禁止的 tw-* 引用
rg -n 'var\(--tw-' frontApps/apps frontApps/packages

# 自创变量名
rg -n -- '--my-|--custom-|--app-' frontApps/apps frontApps/packages

# 幽灵变量引用（全仓无定义）
rg -n -- '--doodle-|--ui-glass-|--ease-out|--default-transition-duration|--blur-' frontApps/apps frontApps/packages
```


<!-- 真实范例与常见错误 -->

## 真实范例

### ✅ 好例
- [packages/ui/src/components/menu/index.scss](../../../frontApps/packages/ui/src/components/menu/index.scss) — CSS 变量选中态
- [packages/ui/src/styles/settings.scss](../../../frontApps/packages/ui/src/styles/settings.scss) — 变量定义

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

// ❌ 幽灵变量（全仓无定义）
.card { box-shadow: var(--ui-glass-shadow); }
```

## 常见错误

| 错误 | 修复 |
|------|------|
| 硬编码颜色 | 改 CSS 变量 |
| 自创 `--my-color` | 找已有 `--ice-color-*` |
| `box-shadow: 0 2px 8px #000` | 改 `var(--ui-shadow-soft)` |
| `var(--ui-glass-shadow)` / `var(--doodle-paper)` | 改 `var(--ui-shadow-soft)` / `var(--ice-color-bg-100)` |
| 跨包 `@import '@pkg/ui/src/styles/...'` | 改 `@pkg/styles` |
| 用 `h()` 渲染 DOM + 内联样式 | 改 TSX + class |
