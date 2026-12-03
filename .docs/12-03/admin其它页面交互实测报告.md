# admin 其它页面交互实测报告（第二轮）

> 日期：2026-12-03　|　审查人：界面交互设计专家　|　状态：待修复
> 审查对象：线上 `https://zandian.fight4beauty.com`（生产构建，登录态 icestone）
> 方式：真实浏览器 CDP 实测 + 统一 DOM 审计脚本 + WCAG 2.2 对照
> 前序报告：`.docs/12-03/admin交互实测审查报告.md`（第一轮，聚焦 `/share/home`）

---

## 一、审查范围

上一轮已测 `/landing`、`/share/home`、`/resume/list`；本轮覆盖**其它代表性页面**，按类型抽样（项目共 175 个页面，其中 100+ 为 tools 工具页）：

| 类型 | 页面 | 页面语义快照（main/header/nav/footer · h1/h2） |
|------|------|------|
| C 端公开 | `/home/login` | 0/0/0/0 · 0/1 |
| C 端公开 | `/share/rank` | 0/1/1/0 · 1/0 |
| C 端公开 | `/share/search` | 0/1/1/0 · 0/0 |
| C 端公开 | `/share/work` | 0/1/1/0 · 0/0 |
| C 端公开 | `/blog` | 1/1/1/0 · 0/2 |
| C 端公开 | `/weather` | 0/1/1/0 · 1/1 |
| 后台 | `/admin/share/list` | 0/0/0/0 · 0/1 |
| 后台 | `/admin/share/review` | 0/0/0/0 · 0/1 |
| 后台 | `/setting/account` | 0/0/0/0 · 0/1 |
| 后台 | `/workflow/list` | 0/0/0/0 · 0/1 |
| 后台 | `/permission/account` | 0/0/0/0 · 0/1 |
| 后台 | `/market/quotes` | 0/0/0/0 · 0/1 |
| 后台 | `/welcome` | 0/0/0/0 · 0/0 |
| 工具页 | `/tools/date-converter` | 1/1/0/0 · 1/0 ✅ |

**关键观察**：工具页（`ToolPageShell` 统一壳）语义结构完整，而 C 端公开页与后台页普遍缺 `<main>`、多数缺 `<h1>`。这是**架构层面的不一致**，不是单页疏漏。

---

## 二、问题清单

### P1 · 全局语言选择器无无障碍名称（影响所有页面）

**现象**：顶栏语言切换器的 combobox 无任何可访问名称，屏幕阅读器用户只知道有个下拉框，无法得知是"语言选择"。

**证据**：`role="combobox"` 的 input 上 `aria-label` / `aria-labelledby` 均为空；邻近可见文案"简体中文"是**当前值**而非标签。

**影响面**：所有带顶栏的页面（C 端 `LandingHeader` + 后台 `MainLayout`），实测 13 个页面全部命中，是覆盖面最广的单点问题。

**代码位置**：
- `apps/admin/src/components/localeToggle/index.tsx:26-32` — `<Select>` 未传 `ariaLabel`
- 消费点：`LandingHeader.tsx:167`、`layouts/MainLayout/index.tsx:268`

**修复建议**：沿用第一轮已建立的 `@pkg/ui` Select `ariaLabel` 契约：
```tsx
<Select
  class="locale-toggle__select"
  ariaLabel={t('common.languageSelect')}  // 三语各补一个 key：语言 / Language / 言語
  ...
/>
```

---

### P1 · 后台布局缺 `<main>` 地标与 `<h1>`（影响所有后台页）

**现象**：7 个后台页面全部无 `<main>`、无 `<h1>`，只有 h2。读屏用户无法用 landmark 跳转主内容区，标题层级从 h2 起跳。

**证据**：`/admin/share/list` 等 7 页快照均为 `main:0, h1:0, h2:1`；对照工具页 `main:1, h1:1`。

**代码位置**：
- `apps/admin/src/layouts/MainLayout/index.tsx:167` — 根元素 `<div class="main-layout">`
- 同文件 `:203-206` — 内容区 `<section class="main-content">`
- 侧栏 `components/sidebarMenu/index.tsx:110` — `<div id="main-sidebar">`，无 `<nav>`

**修复建议**：在布局层一处修复，全后台受益：
- 根 `<div>` → `<div>` 保留（承载整体布局），把 `:203` 的 `<section class="main-content">` 改成 `<main class="main-content">`
- 补 sr-only h1（内容随路由 meta.title 变化，或统一"管理后台"）
- 侧栏 `<div id="main-sidebar">` → `<nav id="main-sidebar" aria-label="主导航">`
- 参考范式：`components/ToolPageShell/index.tsx:45,48`（h1 + main 的正确写法）

> 注意：第一轮只修了 `/share/home` 单页。当时判断"两页质量不一致"，现在看是**系统性**的——应在布局层根治，而非逐页补。

---

### P2 · 后台表格列筛选器键盘完全不可达

**现象**：分享管理页 6 个列筛选器（平台/类型/状态/链接状态/文件树/刮削状态）`tabindex="-1"`，键盘 Tab 遍历无法到达，`document.querySelectorAll(...).filter(e => e.tabIndex >= 0).length === 0`。实测鼠标点击可正常弹出筛选菜单（"夸克网盘/阿里云盘/百度网盘…"），即功能对鼠标用户可用、对键盘用户不可用。

**附加问题**：6 个触发器的可访问名称都只有图标的 `aria-label="filter"`，即使能聚焦也无法区分是哪个列。

**代码位置**：
- 根因在 antd fork：`packages/ant-design-vue/components/table/hooks/useFilter/FilterDropdown.tsx:557-562` 硬编码 `tabindex={-1}`
- `@pkg/ui` Table 是薄封装（`packages/ui/src/components/table/index.tsx:5-10`），未做无障碍增强

**修复建议**：在 fork 层把 `tabindex={-1}` 改为 `tabindex={0}`，并把触发器 aria-label 拼上列名（`aria-label={`筛选 ${column.title}`}`）。若担心影响 antd 其它行为，可在 `@pkg/ui` Table 封装层用 mounted hook 批量补齐 tabindex 与 aria-label（与第一轮 Select 范式一致）。

---

### P2 · 后台筛选输入框前缀文本未与 input 关联

**现象**：分享管理页"标题"筛选框视觉上有前缀文字，DOM 是 `<span class="ice-input-prefix">标题</span><input>`，两者无 `label for` / `aria-label` 关联。读屏用户拿到的是一个无名 textbox。

**证据**：`input.labels.length === 0`、`aria-label === null`、`placeholder === ''`。

**代码位置**：
- `packages/core/src/components/search-table/widgets/input.tsx:13-21` — `prefix={props.label}` 仅作视觉前缀
- `packages/core/src/components/search-table/widgets/select.tsx:64-85` — Select 同样只渲染可见 label
- 业务配置：`apps/admin/src/views/admin/share/list/index.tsx:280-299`

**修复建议**：在 search-table widget 层统一补 `aria-label={props.label}`（Input 走原生属性；Select 走第一轮 `@pkg/ui` 的 `ariaLabel` prop）。一处修复，所有用 search-table 的后台页（实测 `/admin/share/list`、`/setting/account`、`/permission/account`、`/workflow/list`、`/market/quotes` 均命中）同步生效。

---

### P3 · C 端导航按钮缺 `type` 属性

**现象**：`LandingHeader` 的导航按钮无 `type`（实测每页 7 个）。当前不在 `<form>` 内，不会误提交，风险低。

**代码位置**：`apps/admin/src/components/landing/LandingHeader.tsx:70-78`

**修复建议**：补 `type="button"`。

---

### 待复核 · 后台分享管理页标题搜索

**现象**：用真实键盘输入（`execCommand('insertText')`）填入标题关键词并点击"搜索"后，列表总数与首屏数据未变化；网络请求中未见带 keyword 参数的新请求。

**但**：测试过程中页面操作列按钮出现时有时无（疑似列表虚拟渲染或状态波动），无法排除自动化操作时序干扰。

**建议**：请人工在 `/admin/share/list` 的"标题"框输入一个确定存在的词（如页面里可见的"神墓"）并点搜索，确认是否过滤。**先不要按 bug 修**，复核后再定。

---

### 性能观察（非交互缺陷）

`/share/rank` 的 `/api/share/rank?type=hot&limit=20` 实测耗时 **19.4 秒**，期间页面持续转圈，用户感知明显。功能最终正常（20 条榜单渲染成功），属后端性能问题，建议单独排期。

---

## 三、确认正常的交互（本轮）

| 项目 | 页面 | 实测结果 |
|------|------|---------|
| 日期/时间戳/ObjectId 互转 | `/tools/date-converter` | 输入 `2026-09-16 09:30:00` 正确输出 7 种格式，含星期、ISO、GMT、双时间戳、ObjectId、Excel 序列 |
| 工具页语义结构 | `/tools/date-converter` | main=1、h1=1，返回按钮有 `aria-label`，主题色按钮有 `title` |
| 榜单数据与切页 | `/share/rank` | 热度榜/近一周上新 tab 可切换，20 条数据正确渲染 |
| 空态反馈 | `/share/search` | 无关键词时显示"输入关键词开始搜索"，符合预期 |
| 表格列筛选（鼠标） | `/admin/share/list` | 点击筛选图标正确弹出平台选项菜单 |
| 后台数据加载与分页 | 7 个后台页 | 列表、分页器（1/2/3/2130 页）、20条/页切换均正常 |
| 页面文本对比度 | 暗色/亮色 | 第一轮已验证，本轮无回退 |

---

## 四、与上一轮对比

| 维度 | 第一轮 | 第二轮 |
|------|--------|--------|
| 范围 | 3 条核心路径 | 其它 14 个代表页 |
| 问题性质 | 单页无障碍缺失 | **系统性架构不一致** |
| 关键结论 | 修了 `/share/home` 的 6 个筛选 Select + main/h1 | 同样问题在**所有**后台页和多数 C 端页仍存在，且语言选择器是全局单点 |
| 修复策略 | 业务页逐页补 | 应在**布局层 / 公共组件层**根治，避免逐页打补丁 |

---

## 五、建议修复顺序

1. **P1 全局语言选择器 ariaLabel** — 1 个文件 + 3 语 key，覆盖面最大，成本最低
2. **P1 后台布局 main/h1/nav** — 1 个布局文件，会同时改善 7+ 页
3. **P2 search-table widget aria-label** — 1 个公共包，覆盖所有后台筛选表单
4. **P2 antd fork 表格筛选 tabindex/aria** — 需评估 fork 改动影响面
5. **P3 LandingHeader button type** — 顺手补
6. **人工复核** 标题搜索 + 1440px 语言选择器鼠标点击（第一轮遗留）

> 本次为审查，未修改任何代码。证据 DOM 快照见正文，截图在 `.temp/ui-audit/`（第一轮）。
