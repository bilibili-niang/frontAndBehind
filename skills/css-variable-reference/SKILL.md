---
name: css-variable-reference
description: 项目全局 CSS 变量速查（P0/P1/P2）。Invoke when 编写 .scss/.css、查颜色/阴影/圆角/间距/字体/动画值。禁硬编码与 rgba(var()), 透明度用 color-mix()。
---

# CSS Variable Reference Skill

> 项目全局 CSS 自定义属性速查与使用指南（仅收录已定义变量）

## 概述

本项目前端运行时使用统一的 CSS 自定义属性（CSS Variables），所有样式编写**必须引用这些变量**，禁止硬编码颜色值。本 Skill 提供已定义变量清单和使用规范。

## 变量总览

### 变量体系选择

统一使用 `--ice-color-*` / `--color-text-*` / `--ui-*` 等已定义变量（详见 P0 / P1），不要混用 Sass 变量与 CSS 变量。

---

### P0 — 必须使用的核心变量

#### 文本颜色 `--color-text-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--color-text-base` | `rgba(0, 0, 0, 0.87)` | 主文本、标题、正文 |
| `--color-text-secondary` | `rgba(0, 0, 0, 0.6)` | 次要文本、说明文字、placeholder |
| `--color-text-tertiary` | `rgba(0, 0, 0, 0.5)` | 三级文本、辅助信息 |
| `--color-text-disabled` | `rgba(0, 0, 0, 0.38)` | 禁用状态文本 |

#### 边框颜色 `--color-border-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--color-border-base` | `#e5e4e4` | 主边框、输入框边框、表格边框 |
| `--color-border-secondary` | `#f2f5f7` | 次边框、卡片内分割 |
| `--color-border-split` | `#edf0f2` | 分割线 |

#### ICE UI 背景色 `--ice-color-bg-*`
| 变量 | 值 | 视觉 | 用途 |
|------|-----|------|------|
| `--ice-color-bg-50` | `#fdfdfd` | 最浅白 | 特殊区域底色 |
| `--ice-color-bg-100` | `#fcfcfc` | 极浅 | 页面底色变体 |
| `--ice-color-bg-200` | `#fafafa` | 浅灰 | **页面背景（推荐）** |
| `--ice-color-bg-300` | `#ffffff` | 纯白 | **卡片/容器背景（推荐）** |
| `--ice-color-bg-400` | `#f6f6f6` | 灰 | 悬浮层背景 |
| `--ice-color-bg-500` | `#f2f2f2` | 中灰 | 深色区块 |
| `--ice-color-bg-800` | `#dee2e6` | 深灰 | 深色背景（表头等） |

#### ICE UI 主色调 `--ice-color-primary-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--ice-color-primary` / `-500` | `#3b82f6` | **主按钮、链接、选中态** |
| `--ice-color-primary-50` | `#eff6ff` | 主色极浅背景（标签、高亮行） |
| `--ice-color-primary-100` | `#dbeafe` | 主色浅背景 |
| `--ice-color-primary-300` | `#93c5fd` | 主色中浅（次要链接） |
| `--ice-color-primary-600` | `#2563eb` | 主色深（hover 态） |
| `--ice-color-primary-700` | `#1d4ed8` | 主色更深（active 态） |
| `--ice-color-primary-01 ~ -09` | `rgba(59,130,246, 0.1~0.9)` | 主色透明度阶梯（遮罩、渐变） |

#### 危险色 `--ice-color-danger-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--ice-color-danger` | `#eb2f06` | 删除、错误、警告 |
| `--ice-color-danger-hover` | `rgba(235, 47, 6, 0.7)` | hover 态 |
| `--ice-color-danger-active` | `#cf1322` | active 态 |

---

### 禁止使用（全仓无定义 / 禁引用）

| 前缀或变量 | 说明 |
|------|------|
| `--tw-*` | Tailwind CSS 内部变量，业务代码严禁引用 |
| `--doodle-*` | 幽灵变量，全仓无定义，引用渲染为空 |
| `--ui-glass-*` | 幽灵变量，全仓无定义；阴影改用 `--ui-shadow-*` |
| `--ease-out` / `--default-transition-duration` / `--blur-*` | 幽灵变量，transition/animation 内声明整条失效；改用 `--interaction-easing` / `--interaction-transition` |

---

## 颜色透明度处理

CSS 变量存的是完整颜色字符串（如 `#fcfcfc`、`rgba(0,0,0,0.6)`），**不能**直接用 `rgba(var(--xxx), α)` 加透明度——浏览器会丢弃整条规则。

### 决策顺序

1. **先查项目是否已有透明度阶梯变量**（如 `--ice-color-primary-01 ~ -09`、`--ice-color-danger-hover` 等）→ 直接用
2. 没有现成阶梯 → 用 `color-mix(in srgb, var(--xxx) N%, transparent)`
3. 永远不要用 `rgba(var(--xxx), α)` / 硬编码 `rgba(R, G, B, α)`

### 常用映射

| 想要的 α | `color-mix` 百分比 | 示例 |
|---|---|---|
| 0.95 | 95% | `color-mix(in srgb, var(--ice-color-bg-100) 95%, transparent)` |
| 0.8  | 80% | `color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent)` |
| 0.5  | 50% | `color-mix(in srgb, var(--color-text-base) 50%, transparent)` |
| 0.12 | 12% | `color-mix(in srgb, var(--color-text-base) 12%, transparent)` |

### 完整示例

```scss
// ❌ 错误：rgba 第一个参数不接受颜色字符串，整条规则会被浏览器丢弃
.topbar {
  background: rgba(var(--ice-color-bg-100), 0.8);
}

// ✅ 正确：用 color-mix，alpha 0.8 → 80%
.topbar {
  background: color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent);
}

// ✅ 主色透明度有现成阶梯，优先使用
.tag {
  background: var(--ice-color-primary-02);  // 等价 rgba(主色, 0.2)
}
```

### 浏览器支持

`color-mix()` 属于 CSS Color Module Level 5，Chrome 111+ / Safari 16.2+ / Firefox 113+（2023 起），admin 后台与小程序 H5 完全覆盖。

---

## 注意事项

1. **Sass 变量 `$xxx` 与 CSS 变量 `var(--xxx)` 是两套系统**：Sass 变量编译时替换，CSS 变量运行时解析。跨包场景下 Sass 变量可能不可用，优先使用 CSS 变量
2. 遇到 `Undefined variable $xxx` SCSS 编译错误时，将 `$xxx` 替换为具体值或对应的 `var(--css-var)`
3. 项目规则 AGENTS.md §7.3 是权威约束，本 Skill 是辅助速查工具
4. 新增/变更变量定义后，须同步更新本文件并核对 `frontApps/packages/ui/src/styles/settings.scss`

---

## 详细参考（references/）

- [p1-p2-variables.md](references/p1-p2-variables.md)：P1/P2 变量表
- [patterns.md](references/patterns.md)：常用模式速查
- [palette.md](references/palette.md)：调色板速查
