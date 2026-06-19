---
name: glassmorphism-dev
description: Glassmorphism（玻璃拟态）磨砂风格开发指南。Invoke when 涉及毛玻璃/磨砂/backdrop-filter/磨砂效果/Glass/凌镜/冰霜效果时。内容: 磨砂效果实现方式, 公共 CSS 变量抽取建议, 好/反例代码。
---

# Glassmorphism（玻璃拟态）开发规范

## 何时使用

- 需要毛玻璃/磨砂背景效果（导航栏、悬浮卡片、弹窗遮罩）
- 使用 `backdrop-filter: blur()` 实现背景模糊
- 设计稿中出现"半透明 + 模糊"风格的组件

## 何时不使用

- 普通不透明卡片（直接用 `--ice-color-bg-300` + `border` 即可）
- 纯装饰性模糊（背景特效如 login 页的模糊光斑，不算 UI 组件）

## 核心实现方式

### 1. 已有公共类：`ui-liquid-glass-surface`

项目中已封装好磨砂组件基础类，**优先使用它**，无需自己写 backdrop-filter。

```tsx
// ✅ 推荐：直接加 class
<AntInput class={[className, 'ui-liquid-glass-surface']} />

// ✅ 组件已有 effect prop 时传 liquid-glass
<Checkbox effect="liquid-glass" />
<Radio effect="liquid-glass" />
<Switch effect="liquid-glass" />
<Input effect="liquid-glass" />
```

已有 `effect="liquid-glass"` 支持的组件：
- `Checkbox`、`Radio`、`Switch`、`Input`、`InputNumber`
- `Select`、`Menu`、`Tabs`、`Tag`、`PropertyTabs`、`Slider`

### 2. 自定义磨砂效果（无公共类时）

若 `ui-liquid-glass-surface` 不满足需求，按以下模板实现：

```scss
// ✅ 正确模板（参考 LandingHeader.scss）
// 透明度统一用 color-mix，禁止 rgba(var(--xxx), α) 写法（详见 style-writing §4.1）
.glass-panel {
  background: color-mix(in srgb, var(--ice-color-bg-100) 80%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border-base);
}

// ✅ 或使用已有 --glass-* 变量（file-manager 中定义）
.glass-panel {
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
```

### 3. 磨砂覆盖层（如弹窗遮罩背景）

```scss
.glass-overlay {
  background: color-mix(in srgb, var(--ice-color-bg-100) 70%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
```

## 公共 CSS 变量抽取（建议）

当前项目磨砂变量分散在两处，应统一抽取到 `@pkg/styles`：

| 变量 | 当前定义位置 | 建议抽取位置 |
|------|------------|------------|
| `--glass-bg` | `apps/file-manager/src/App.scss` | `@pkg/styles/src/variables/` |
| `--glass-bg-strong` | `apps/file-manager/src/App.scss` | `@pkg/styles/src/variables/` |
| `--glass-shadow` | `apps/file-manager/src/App.scss` | `@pkg/styles/src/variables/` |
| `ui-liquid-glass-surface` | 各组件内部分散定义 | `@pkg/styles/src/atomic/` |

**抽取步骤**：
1. 在 `@pkg/styles/src/variables/` 新建 `glass-variables.scss`
2. 定义浅色/深色主题下的 `--glass-*` 变量
3. 在 `atomic/` 下定义 `.ui-liquid-glass-surface` 全局类样式
4. 删除 `file-manager/App.scss` 中的重复定义
5. 删除各组件内分散的 `ui-liquid-glass-surface` 样式

## 真实范例

### ✅ 好例

- [apps/admin/src/components/landing/LandingHeader.scss](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/components/landing/LandingHeader.scss) — 磨砂导航栏，正确使用 `backdrop-filter` + 透明度背景
- [packages/core/src/views/login/style.scss:183](file:///Z:/notebook/apiTemp/frontApps/packages/core/src/views/login/style.scss) — 登录页背景模糊
- [packages/ui/src/components/input/index.tsx](file:///Z:/notebook/apiTemp/frontApps/packages/ui/src/components/input/index.tsx) — 使用 `ui-liquid-glass-surface` 类

### ❌ 反例

```scss
// ❌ 硬编码 rgba 值，无 CSS 变量
.glass { background: rgba(255, 255, 255, 0.8); }

// ❌ 缺 -webkit-backdrop-filter，移动端 Safari 不支持
.glass { backdrop-filter: blur(12px); }

// ❌ blur 值过大影响可读性
.glass { backdrop-filter: blur(50px); }

// ❌ rgba(var(--xxx), α) 写法无效——CSS 变量是完整颜色字符串，rgba 第一个参数不接受
//    浏览器会丢弃整条规则；改用 color-mix(in srgb, var(--xxx) N%, transparent)
.glass { background: rgba(var(--ice-color-bg-100), 0.8); }

// ❌ 自创变量名，未使用 --glass-*
.glass { background: var(--my-bg); }
```

## Checklist

- [ ] 优先使用 `ui-liquid-glass-surface` 类或 `effect="liquid-glass"` prop
- [ ] 无公共类时，使用 `backdrop-filter` + CSS 变量实现
- [ ] 必须同时写 `-webkit-backdrop-filter`（Safari 兼容）
- [ ] 背景色使用 CSS 变量（如 `var(--ice-color-bg-100)` 或 `var(--glass-bg)`），禁止硬编码
- [ ] **透明度统一用 `color-mix(in srgb, var(--xxx) N%, transparent)`，严禁 `rgba(var(--xxx), α)`（无效写法，规则会被丢弃）**
- [ ] blur 值建议 `8px~20px`，过大影响可读性
- [ ] 透明度建议 `0.6~0.85`，过透则磨砂效果不明显
- [ ] 深色/浅色主题自适应（用 CSS 变量，不写死）
