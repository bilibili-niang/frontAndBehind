# admin 项目交互实测审查报告

> 日期：2026-12-03　|　审查人：界面交互设计专家　|　状态：已实施（P1/P3 已修复，见文末）
> 审查对象：线上 `https://zandian.fight4beauty.com`（生产构建，登录态：icestone）
> 方式：真实浏览器 CDP 实测 + DOM 审计 + WCAG 2.2 对照
> 证据截图：`.temp/ui-audit/`（landing-desktop / share-home / lang-dropdown / admin-dark）
> 修复提交：`8e99945a`（已推送 main）

---

## 一、结论先行

实测了落地页（`/landing`）、资源分享页（`/share/home`）、后台列表页（`/resume/list`）三条核心路径，**核心交互链路全部可用**：

- ✅ 导航跳转、搜索提交（落地页输入 `movie` → 跳转 `/share/home?keyword=movie`，关键词正确回填并过滤出结果）
- ✅ 语言切换器显示三语原生名，切换/持久化/URL 前缀联动正常（上一轮已核查持久化闭环）
- ✅ 暗色模式切换正常并持久化（`ice-theme-mode=dark`），配色适配完整
- ✅ 落地页语义结构完整（main/nav/header/footer + 唯一 h1 + h2 层级）

**发现 3 个确定问题 + 2 个优化点，均集中在「资源分享页」的无障碍层，不影响视觉用户使用，但会让读屏用户无法操作筛选器。** 属于 WCAG 2.2 AA 合规缺口。

---

## 二、问题清单（按严重度排序）

### P1｜筛选下拉框缺少可访问名称（读屏用户无法区分）

**页面**：`/share/home` 资源分享页
**现象**：6 个筛选 Select（全部平台 / 最新收录 / 全部 / 全部国家地区 / 全部年份 / 全部标签）+ 分页器 1 个，共 7 个 `role="combobox"`，全部没有 `aria-label` / `aria-labelledby` / 关联 `<label>`。
实测 DOM 审计：`totalCombobox: 7, unlabeled: 7`。

**影响**：视觉用户看得到每个框的默认文案（"全部平台"等）能识别，但读屏用户 Tab 到这些控件时只会听到"combobox 折叠"，7 个框完全无法区分，等于筛选功能对读屏用户不可用。

**根因**：`views/share/home/index.tsx:417-468` 的 6 个 `<Select>` 只传了 `placeholder`/`class`/`options`，未传 aria 属性；`@pkg/ui` 的 Select 封装（`packages/ui/src/components/select/index.tsx:23-29`）虽然通过 `{...attrs}` 可透传任意属性，但没有显式声明 aria 相关 prop，业务侧也没传。

**修复建议**：给每个 Select 传 `aria-label`（用已有 i18n key，随语言切换）：

```tsx
<Select
  class="share-home__platform-select"
  aria-label={t("shareAdmin.filter.platform")}
  placeholder={t("dict.platformAll")}
  ...
/>
```

更彻底的做法是在 `@pkg/ui` 的 Select props 里显式声明 `ariaLabel?: string` 并绑到内部 input，形成契约化能力（6 个框 + 其他页面可复用）。注意底层 antd Select 无 `aria-label` prop，靠 attrs 透传可能落到 wrapper 而非内部 input，需在 `@pkg/ui` 封装层显式落到 `input` 上并用 `<label for>` 或 `aria-labelledby` 关联。

---

### P1｜分享页缺少 `<main>` 地标与标题层级

**页面**：`/share/home`
**现象**：实测 `main:0, nav:1, header:1, footer:0, h1:0, h2:0`。根元素是 `<div class="share-home">`（`index.tsx:392`），整页无任何 `h1`/`h2`。对比落地页 `/landing`：`main:1, nav:1, header:1, footer:1, h1:1, h2:2`，结构完整。
**影响**：读屏用户无法用"跳到主内容"快捷导航，也无法通过标题列表了解页面结构；SEO 上分享页缺失 h1 语义信号。
**修复建议**：
- 根元素 `<div class="share-home">` → `<main class="share-home">`（`LandingHeader` 自身已是 `<header>`，放在 main 内即可；或调整结构让 header 在 main 外）。
- hero 区加一个视觉可隐藏的 `<h1 class="sr-only">{t("sharePublic.homeList.title")}</h1>`（若设计要求不显示标题），或用真实可见标题。
- 结果列表容器加 `<h2>`（如"共 N 部作品"当前是普通文本，可升级为 h2）。

---

### P2｜语言切换器键盘展开依赖 Enter，鼠标点击展开不稳定

**页面**：后台顶栏（`/resume/list` 实测）
**现象**：用 CDP 鼠标点击 `.locale-toggle__select` 外壳后，DOM 出现 `ice-select-focused` 但下拉未渲染（`.ice-select-open` 为 0）；改用键盘 Enter 于内部 input 后正常展开三语选项。
**影响**：可能只是自动化点击落点问题（超宽视口下点击坐标 x≈2209），真人对准控件点击大概率正常。**未确认是产品 bug**，标记为待人工复核项而非确定缺陷。
**建议**：人工在 1440px 常规视口下点击语言选择器确认一次；若鼠标点击确实不展开，检查 `ui-liquid-glass-popup` 弹窗层是否拦截了 pointer 事件。

---

### P3｜焦点可见性偏弱（可优化）

**页面**：`/share/home` 筛选器
**现象**：下拉聚焦时内部 input `outline: none 2.5px`，仅靠 wrapper 的 `box-shadow: 0 0 4px rgba(15,23,42,0.2)` 提供反馈，4px 扩散、20% 透明度在亮色背景下对比很弱。
**建议**：按 WCAG 2.2 Focus Appearance（2.4.11 AA），焦点指示器面积和对比度需提升。可在 `@pkg/ui` 的 focus 态加 `outline: 2px solid var(--ice-color-primary-600); outline-offset: 2px`，用 CSS 变量，不硬编码色值。

---

### P3｜按钮缺少 type 属性（低风险）

**现象**：分享页 7 个 `<button>` 未声明 `type`，在 antd/ice 组件外的裸 button 若被放进 `<form>` 会默认 `type="submit"` 误触发提交。当前页面无 form 包裹，未造成实际 bug。
**建议**：组件封装层统一补 `type="button"`，消除隐患。

---

## 三、确认正常的交互（避免误报）

| 检查项 | 结果 |
|--------|------|
| 落地页 → 搜索页关键词传递 | ✅ URL 带 `keyword=movie`，结果页输入框回填 `movie`，结果正确过滤 |
| 语言切换器显示 | ✅ 简体中文 / English / 日本語 三项原生名，非 zh-CN 代码 |
| 语言持久化 + URL 前缀联动 | ✅ localStorage key=`locale`，切换后 html lang/dayjs/antd 同步（上轮核查） |
| 暗色模式 | ✅ `<html theme="dark">`，持久化 `ice-theme-mode=dark`，表格/按钮/侧栏全部适配 |
| 落地页语义 | ✅ main/nav/header/footer 齐全，h1 唯一，img 均有 alt |
| 后台列表数据/空态 | ✅ 共 3 条数据正常渲染（"暂无数据"为加载中瞬态快照，非 bug） |
| 图片加载 | ✅ 27 张图全部加载成功，卡片的"暂无海报"是内容缺失非加载失败 |

---

## 四、影响面与风险

- 问题集中在 C 端资源分享页（`/share/home`）—— 这是 SEO 收录与 C 端流量的核心落地页，无障碍合规缺口会影响残障用户留存与合规审计。
- 修复需改 `@pkg/ui` Select 封装 + 业务页 6 处 Select + 页面根元素语义，改动面小、无后端依赖。
- aria-label 文案用现有 i18n key，随三语切换自动适配，无需新增翻译字段（若现有 key 语义不符再补）。

---

## 五、后续行动与实施状态

- [x] P1：为 6 个筛选 Select 补 aria-label —— `@pkg/ui` Select 新增 `ariaLabel` prop + vnode 钩子写入内部 combobox input；分享页 6 个 Select + 搜索 Input 接入；三语补 6 个 aria key
- [x] P1：分享页加 `<main>` 地标（header 留在外，对齐落地页），补 sr-only h1；结果数升级为 h2
- [x] P3：Select focus 态补 `outline: 2px solid var(--ice-color-primary)` + `outline-offset: 1px`
- [ ] P2：人工在 1440px 视口复核语言选择器鼠标点击（疑为超宽视口自动化落点问题，非代码缺陷）
- [ ] P3（低优）：裸 button 补 `type="button"`（LandingHeader 导航项，不在 form 内不会误提交，未纳入本次修复）
- [ ] 修复上线后重跑 DOM 审计，确认 `unlabeled: 0`、`main:1`、`h1:1`

### 实施记录（commit `8e99945a`）

| 文件 | 改动 |
|------|------|
| `packages/ui/src/components/select/index.tsx` | 新增 `ariaLabel` prop，经 `onVnodeMounted`/`onVnodeUpdated` 写入 `input[role="combobox"]` |
| `packages/ui/src/components/select/style.scss` | focused 态补 2px 主色 outline |
| `views/share/home/index.tsx` | main 地标 + sr-only h1 + h2 + 6 Select ariaLabel + 搜索 Input aria-label |
| `views/share/home/index.scss` | `.share-home__sr-only` + h2 默认样式清零 |
| `locales/{zh-CN,en-US,ja-JP}/sharePublic.json` | 补 pageTitle/heroLabel/searchAria/sortLabel/yearLabel/tagLabel |

**验证**：改动 TSX 定向 ESLint 通过、三语 JSON 语法校验通过；整仓 typecheck 因其他会话并行改动（vue-i18n / @zandian/contracts / @pkg/json-render stub 缺失）红灯，报错列表无本次改动文件。受依赖缺失影响本地 build/dev server 未启动，线上为旧构建，DOM 复测待部署后执行。

> 截图证据在 `.temp/ui-audit/`，可按需查看。
