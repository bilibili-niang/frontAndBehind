---
name: css-variable-reference
description: 项目全局 CSS 自定义属性速查（P0/P1/P2 三级，130+ 变量）。Invoke when 编写 .scss/.css 文件、查颜色/阴影/圆角/间距/字体/动画值。严禁硬编码颜色/阴影/圆角,必须用 CSS 变量;严禁混用 Sass 变量与 CSS 变量;颜色透明度统一用 color-mix(in srgb, var(--xxx) N%, transparent),严禁 rgba(var(--xxx),α)。
---

# CSS Variable Reference Skill

> 项目全局 CSS 自定义属性速查与使用指南

## 概述

本项目前端运行时存在多套 CSS 自定义属性（CSS Variables），所有样式编写**必须引用这些变量**，禁止硬编码颜色值。本 Skill 提供完整的变量清单和使用规范。

## 变量总览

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

### P1 — UI 组件与布局变量

#### UI 基础 `--ui-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--ui-bg` | `#ffffff` | 组件默认背景 |
| `--ui-bg-hover` | `rgba(0,0,0,0.03)` | hover 背景 |
| `--ui-bg-lighten-2` | `#f7f7f7` | 浅灰背景区 |
| `--ui-bg-lighten-4` | `#f2f2f2` | 更深灰背景 |
| `--ui-popup-bg` | `#fff` | 弹出层背景 |
| `--ui-text` | `rgba(0,0,0,0.87)` | UI 文本色 |
| `--ui-border-color` | `#e5e4e4` | UI 边框色 |

#### Glass 效果 `--ui-glass-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--ui-glass-bg` | `#ffffff` | glass 容器背景 |
| `--ui-glass-bg-hover` | `#f7f7f7` | glass hover |
| `--ui-glass-bg-active` | `#f2f2f2` | glass active |
| `--ui-glass-blur` | `0px` | glass 模糊半径 |
| `--ui-glass-border` | `#e5e4e4` | glass 边框 |
| `--ui-glass-border-strong` | `#d9d9d9` | glass 强调边框 |
| `--ui-glass-shadow` | `0 4px 12px rgba(15,23,42,0.08)` | **卡片阴影（推荐）** |
| `--ui-glass-shadow-hover` | `0 6px 16px rgba(15,23,42,0.1)` | 卡片 hover 阴影 |

#### 阴影 `--ui-shadow-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--ui-shadow-soft` | `0 0 4px rgba(15,23,42,0.2)` | 柔和阴影 |
| `--ui-shadow-soft-hover` | `0 0 6px rgba(15,23,42,0.25)` | 柔和 hover |
| `--ui-overlay-soft` | `rgba(15,23,42,0.12)` | 遮罩层 |

#### 圆角 `--radius-*`
| 变量 | 值 | px | 用途 |
|------|-----|----|------|
| `--radius-sm` | `0.25rem` | 4px | 小圆角（输入框、标签） |
| `--radius-md` | `0.375rem` | 6px | 中圆角（按钮、小卡片） |
| `--radius-lg` | `0.5rem` | 8px | 大圆角（卡片、弹窗） |
| `--radius-xl` | `0.75rem` | 12px | 超大圆角（对话框） |

#### 文本尺寸 `--text-*`
| 变量 | 值 | px | 用途 |
|------|-----|----|------|
| `--text-xs` | `0.75rem` | 12px | 辅助文字、标注 |
| `--text-sm` | `0.875rem` | 14px | 次要文字、说明 |
| `--text-base` | `1rem` | 16px | 正文（默认） |
| `--text-lg` | `1.125rem` | 18px | 小标题 |
| `--text-xl` | `1.25rem` | 20px | 标题 |
| `--text-2xl` | `1.5rem` | 24px | 大标题 |
| `--text-4xl` | `2.25rem` | 36px | 展示标题 |

每个尺寸都有对应的行高变量：`--text-xs--line-height`、`--text-sm--line-height` 等。

#### 字体 `--font-*`
| 变量 | 值 | 用途 |
|------|-----|------|
| `--font-sans` | `ui-sans-serif, system-ui, sans-serif, ...` | 默认字体族 |
| `--font-mono` | `ui-monospace, ...` | 等宽字体 |
| `--font-weight-medium` | `500` | 中粗 |
| `--font-weight-semibold` | `600` | 半粗 |
| `--font-weight-bold` | `700` | 粗体 |

#### 过渡动画
| 变量 | 值 | 用途 |
|------|-----|------|
| `--default-transition-duration` | `150ms` | 默认过渡时长 |
| `--default-transition-timing-function` | `cubic-bezier(0.4, 0, 0.2, 1)` | 默认缓动函数 |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | 缓出 |
| `--ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | 缓入缓出 |

#### 其他
| 变量 | 值 | 用途 |
|------|-----|------|
| `--blur-sm` | `8px` | 小模糊 |
| `--blur-md` | `12px` | 中模糊 |
| `--spacing` | `0.25rem` (4px) | 基础间距单位 |
| `--ice-modal-offset-top` | `100px` | Modal 顶部偏移 |
| `--ice-modal-offset-extra` | `160px` | Modal 额外偏移 |

---

### P2 — 兼容性变量（新代码勿用）

#### `--v-color-*` 系列
与 `--ice-color-bg-*` 完全对称（bg-50 ~ bg-950）。历史遗留，已在代码中出现但**新代码不应再引入**。

```scss
// ❌ 新代码不要这样写
background: var(--v-color-bg-200);

// ✅ 使用 ice 对应变量
background: var(--ice-color-bg-200);
```

#### `--v-theme-*` 系列
与 `--ice-color-*` / `--color-text-*` 对应。历史遗留，**新代码不应再引入**。若在维护历史页面时遇到，应迁移到 ice 变量体系：

```scss
// ❌ 历史遗留写法（如 error/403 页面）
background: rgb(var(--v-theme-surface));
color: rgb(var(--v-theme-on-surface));

// ✅ 迁移到 ice 变量
background: var(--ice-color-bg-300);
color: var(--color-text-base);
```

---

### 禁止使用

| 前缀 | 说明 |
|------|------|
| `--tw-*` | Tailwind CSS 内部变量，自动生成，业务代码严禁引用 |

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

## 常用模式速查

### 卡片样式
```scss
.my-card {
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

### 表格行
```scss
.table-row {
  border-bottom: 1px solid var(--color-border-split);
  color: var(--color-text-base);

  &:hover {
    background: var(--ui-bg-hover);
  }
}
```

### 主按钮
```scss
.btn-primary {
  background: var(--ice-color-primary);
  color: #fff;
  border-radius: var(--radius-md);

  &:hover {
    background: var(--ice-color-primary-600);
  }

  &:active {
    background: var(--ice-color-primary-700);
  }
}
```

### 危险操作
```scss
.btn-danger {
  color: var(--ice-color-danger);

  &:hover {
    color: var(--ice-color-danger-hover);
  }

  &:active {
    color: var(--ice-color-danger-active);
  }
}
```

### 输入框
```scss
.my-input {
  background: var(--ui-bg);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  color: var(--color-text-base);
  font-size: var(--text-sm);

  &::placeholder {
    color: var(--color-text-secondary);
  }

  &:focus {
    border-color: var(--ice-color-primary);
  }

  &:disabled {
    color: var(--color-text-disabled);
    background: var(--ice-color-bg-100);
  }
}
```

### 标签/徽章
```scss
.badge {
  background: var(--ice-color-primary-50);
  color: var(--ice-color-primary-600);
  border-radius: var(--radius-sm);
  font-size: var(--text-xs);
}
```

---

## 调色板速查

### Blue 色阶 `--color-blue-*`
| 变量 | 用途 |
|------|------|
| `--color-blue-50` | 最浅蓝背景 |
| `--color-blue-500` | 标准 blue |
| `--color-blue-600` | 深 blue（hover） |

### Gray 色阶 `--color-gray-*`
| 变量 | 用途 |
|------|------|
| `--color-gray-50` | 最浅灰 |
| `--color-gray-200` | 浅灰背景 |
| `--color-gray-300` | 中浅灰 |
| `--color-gray-500` | 中灰 |
| `--color-gray-600` | 深灰文本 |
| `--color-gray-700` | 更深灰 |
| `--color-gray-800` | 很深灰 |
| `--color-gray-900` | 最深灰 |

---

## 注意事项

1. **完整变量清单**见 `.docs/06-09/全局CSS变量清单.md`（含所有 130+ 变量的精确值）
2. **Sass 变量 `$xxx` 与 CSS 变量 `var(--xxx)` 是两套系统**：Sass 变量编译时替换，CSS 变量运行时解析。跨包场景下 Sass 变量可能不可用，优先使用 CSS 变量
3. 遇到 `Undefined variable $xxx` SCSS 编译错误时，将 `$xxx` 替换为具体值或对应的 `var(--css-var)`
4. 项目规则 AGENTS.md 的「CSS 变量使用规范」章节是权威约束，本 Skill 是辅助速查工具
