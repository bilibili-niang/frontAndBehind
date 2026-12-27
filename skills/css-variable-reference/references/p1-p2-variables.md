# css-variable-reference — p1-p2-variables.md

<!-- P1/P2 变量表 -->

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

#### 阴影 `--ui-shadow-*`（来源 `frontApps/packages/ui/src/styles/settings.scss`，深浅色各一套）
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

#### 交互过渡（来源 `frontApps/packages/ui/src/styles/settings.scss`）
| 变量 | 值 | 用途 |
|------|-----|------|
| `--interaction-transition` | `220ms` | 标准交互时长 |
| `--interaction-transition-fast` | `150ms` | 快速交互时长 |
| `--interaction-easing` | `cubic-bezier(0.32, 0.72, 0, 1)` | 标准缓动曲线 |

#### 其他
| 变量 | 值 | 用途 |
|------|-----|------|
| `--spacing` | `0.25rem` (4px) | 基础间距单位 |
| `--spacing-md` | `0.75rem` | 中等间距 |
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
