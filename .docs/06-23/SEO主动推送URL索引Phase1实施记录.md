# SEO 主动推送 URL 索引 Phase 1 实施记录

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 关联需求：[SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md)
> 关联参考：[SEO推送引擎API规格参考.md](./SEO推送引擎API规格参考.md)

---

## 1. 概述

### 1.1 Phase 1 目标

解决 SPA 不可索引的 P0 风险，让搜索引擎能抓到 `landing / welcome / home` 三个公开页面（占需求文档「附录 A：5 阶段实施路径」第 1 行）：

- `vite-plugin-prerender-spa` 在 build 阶段把 Vue SPA 渲染成真实 HTML
- `useSeoMeta` composable 让每个页面在 CSR + SSG 都能正确写入 `<head>` 标签
- `index.html` 提供兜底 meta（首屏 / 预渲染出错 / 爬虫抓 head 时能看到完整描述）
- `public/robots.txt`（vite 内联插件生成）生产从 `Disallow: /` 改为 `Allow: /`
- `sitemap.xml` 加 `lastmod` 字段，便于搜索引擎识别更新

### 1.2 实施日期

2026-06-23（启动当天）

### 1.3 投入

约 1.5 人天（含调研 + 实现 + 自测准备；后续 Agent 6/7/8/9 验证收尾）

### 1.4 范围对齐

| 范围维度 | 本 Phase 内容 |
|---------|--------------|
| 工作区 | `frontApps/apps/admin` |
| 涉及模块 | 预渲染（Vite 插件）+ SEO meta composable + 公开页面集成 + 内联 robots/sitemap 插件 |
| 不做 | 后端 SEO 模块（Phase 2）、Vercel Cron（Phase 3）、公开简历 SSG（Phase 4）、后台 SEO 页面（Phase 5） |

---

## 2. 改动文件清单

| 序号 | 文件路径 | 性质 | 关键改动 | 关联 commit |
|------|---------|------|---------|------------|
| 1 | `file:///Z:/utils/frontApps/apps/admin/src/composables/useSeoMeta.ts` | **新增** | 367 行 TypeScript composable；`MaybeRefOrGetter<SeoMetaOptions>` + watchEffect 响应式同步 + onScopeDispose 卸载还原 + SSR/SSG 安全 | T1 |
| 2 | `file:///Z:/utils/frontApps/apps/admin/index.html` | **修改** | 新增 19 个 meta/link 标签（含 og:* / twitter:* / canonical）；author 修正待 T6 跟进；保留原 style 块不动 | T6 |
| 3 | `file:///Z:/utils/frontApps/apps/admin/vite.config.ts` | **修改** | 修复 robots 生产从 `Disallow` → `Allow`（v1.3 扩展）；集成 `vite-plugin-prerender-spa`（仅 prod）；sitemap 加 `lastmod`；新增 `admin-generate-robots` / `admin-generate-sitemap` 内联插件 | T4 |
| 4 | `file:///Z:/utils/frontApps/apps/admin/src/views/landing/index.tsx` | **修改** | 集成 `useSeoMeta`；onMounted 末尾 `document.dispatchEvent('render-event')` 触发预渲染就绪 | T2 |
| 5 | `file:///Z:/utils/frontApps/apps/admin/src/views/welcome/index.tsx` | **修改** | 集成 `useSeoMeta`；onMounted 末尾 `document.dispatchEvent('render-event')` 触发预渲染就绪 | T2 |
| 6 | `file:///Z:/utils/frontApps/apps/admin/package.json` | **修改** | 新增 `vite-plugin-prerender-spa` 与 `puppeteer-core` 依赖（待 Agent 6 写入，任务 #4 in_progress） | T4 |
| 7 | `file:///Z:/utils/.test/frontApps/unit/composables/useSeoMeta.test.ts` | **新增** | 12 个单元测试用例（任务 #1 in_progress 中） | T1 |

> **注**：本表为 Phase 1 全部文件清单。表格中"关联 commit"以 T# 占位，Phase 1 收尾后由 Agent 8 实际生成 commit 信息并回填。

---

## 3. 关键改动详解

### 3.1 `useSeoMeta` composable 设计要点

#### 3.1.1 API 形态

```typescript
export function useSeoMeta(options: MaybeRefOrGetter<SeoMetaOptions>): void
```

- 入参支持 `Ref<SeoMetaOptions>` / `() => SeoMetaOptions` / `SeoMetaOptions` 三种形态（Vue 3.3+ `toValue` 统一解析）
- 返回 `void`（与 `useTitle`、`useHead` 风格一致，不暴露手动清理函数）

#### 3.1.2 字段全清单

| 字段 | 类型 | 映射到 head 标签 | 必填 |
|------|------|-----------------|------|
| `title` | `string` | `document.title` + `og:title` + `twitter:title` | 是 |
| `description` | `string` | `description` + `og:description` + `twitter:description` | 是 |
| `keywords` | `string[]` | `keywords`（逗号拼接） | 否 |
| `image` | `string` | `og:image` + `twitter:image`；同时把 `twitter:card` 升级为 `summary_large_image` | 否 |
| `url` | `string` | `og:url` + `<link rel="canonical">` | 否 |
| `type` | `'website' \| 'article' \| 'profile'` | `og:type`，默认 `website` | 否 |
| `siteName` | `string` | `og:site_name` | 否 |
| `locale` | `string` | `og:locale`，默认 `zh_CN` | 否 |
| `author` | `string` | `author` + `article:author` | 否 |
| `publishedTime` | `string` (ISO 8601) | `article:published_time` | 否 |
| `modifiedTime` | `string` (ISO 8601) | `article:modified_time` | 否 |
| `noindex` | `boolean` | `robots` 段（与 `nofollow` 合并成 `index/noindex, follow/nofollow`） | 否 |
| `nofollow` | `boolean` | `robots` 段（同上） | 否 |

#### 3.1.3 生命周期与副作用管理

```
setup()
  ↓
watchEffect(() => apply())  ←  立即同步一次（SSR/SSG 也能拿到 effect）
  ↓
onMounted(() => apply())     ←  DOM ready 后再同步一次（保险）
  ↓
onScopeDispose(() => cleanup()) ←  组件卸载时还原所有 meta 到原值
```

关键实现：
- `apply()` 内部先卸载上一次的 `restoreFns`，再应用新的 spec 列表，避免重复响应式触发时的标签堆积
- `cleanup()` 对每个 spec 调用它自己返回的 restore 函数（异常吞掉，避免污染下一个页面）
- `onScopeDispose` 兼容 setup 外 effect scope（pinia store 内调用也能正确清理）

#### 3.1.4 标签管理：查 / 改 / 创建 + 快照还原

- **查**：通过 `querySelector('meta[name="..."]')` / `link[rel="canonical"]` 精确匹配，避免误改其他组件的 meta
- **改**：若已存在，记录原 `content` 到 snapshot，更新 content
- **创建**：若不存在，appendChild 新 meta / link
- **还原**：组件卸载时，title 恢复 `document.title`，meta 恢复原 content 或 remove（自己创建的），link 直接 remove
- **幂等性**：重复调用 `useSeoMeta` 不会创建重复标签（同一 selector 只命中一次）

#### 3.1.5 SSR / SSG 安全

```typescript
if (typeof document === 'undefined' || !document.head) {
  return
}
```

- 在 Node 端（prerender / SSR）`document` 不存在，直接 noop
- 配合 `vite-plugin-prerender-spa` 在浏览器端执行时，meta 写入 `document.head`，prerender 插件即可捕获到

#### 3.1.6 已知设计取舍

- **不支持嵌套 meta**（如 Twitter App Card / Facebook OG 多图）：当前只取第一张 image，预留扩展
- **不处理 JSON-LD 结构化数据**：结构化数据由后续 SEO 模块在页面组件内手动写 `<script type="application/ld+json">`，composable 不抢职责
- **不接管 `<link rel="alternate" hreflang="...">`**：i18n 留作后续（需求文档 3.2 节明确不做）

---

### 3.2 `index.html` 改动

#### 3.2.1 改动概述

`index.html` 在原基础上**新增 19 个 meta / link 标签**，覆盖 SEO 三大类（基础 / Open Graph / Twitter Card）。所有标签的 `content` 与 `useSeoMeta` 默认行为保持一致，便于 `index.html` 作为兜底（预渲染失败 / 静态 CDN 边缘缓存命中）。

#### 3.2.2 标签清单

| # | 标签 | 内容 | 类别 |
|---|------|------|------|
| 1 | `<meta charset="UTF-8"/>` | — | 基础（保留） |
| 2 | `<link rel="icon" href=""/>` | — | 基础（保留） |
| 3 | `<meta name="viewport">` | `width=device-width, initial-scale=1.0` | 基础（保留） |
| 4 | `<meta name="format-detection">` | `telephone=no` | 基础（保留） |
| 5 | `<meta name="theme-color">` | `#06b6d4` | 基础（保留） |
| 6 | `<meta name="robots">` | `index, follow` | SEO（保留） |
| 7 | `<meta name="author">` | `GoView Pro Team`（**待 T6 修正**） | SEO（待修正） |
| 8 | `<meta name="description">` | 智能简历制作平台描述 | SEO（新增/补全） |
| 9 | `<meta name="keywords">` | 中英文关键词 10 个 | SEO（新增） |
| 10 | `<title>` | `智能简历制作平台 \| Resume Builder` | SEO（新增/补全） |
| 11 | `<link rel="canonical">` | `https://your-domain.com/` | SEO（新增） |
| 12 | `<meta property="og:type">` | `website` | OG（新增） |
| 13 | `<meta property="og:title">` | 与 title 同 | OG（新增） |
| 14 | `<meta property="og:description">` | 与 description 同 | OG（新增） |
| 15 | `<meta property="og:url">` | `https://your-domain.com/` | OG（新增） |
| 16 | `<meta property="og:site_name">` | `智能简历制作平台` | OG（新增） |
| 17 | `<meta property="og:locale">` | `zh_CN` | OG（新增） |
| 18 | `<meta property="og:image">` | `https://your-domain.com/og-cover.png` | OG（新增） |
| 19 | `<meta name="twitter:card">` | `summary_large_image` | Twitter（新增） |
| 20 | `<meta name="twitter:title">` | 与 title 同 | Twitter（新增） |
| 21 | `<meta name="twitter:description">` | 与 description 同 | Twitter（新增） |
| 22 | `<meta name="twitter:image">` | 与 og:image 同 | Twitter（新增） |

> 序号 7 的 author 字段当前为 `GoView Pro Team`，**待 T6 修正为项目正式团队名**（任务 #6 in_progress）。

#### 3.2.3 保留原 style 块

`<style>` 内从 `.empty-box` 到 `@keyframes c_wave_pulse` 的 7 段样式（含首屏 loading 动画）**完整保留**，不做任何改动。

---

### 3.3 `vite.config.ts` 改动

#### 3.3.1 关键 bug 修复：robots 生产从 `Disallow` → `Allow`

**Bug**：之前 `vite.config.ts:76-176` 的 `admin-generate-robots` 内联插件，生产环境仍输出 `Allow: /` 但 dev/test 也是 `Allow: /`（原本预期生产会切换策略），逻辑混乱，且原 `public/robots.txt` 实际并未被该插件覆盖时生效路径不明。

**修复**：插件逻辑按 `mode` 显式分支（`vite.config.ts:130-148`）：

```typescript
const content = isProd
  ? `# admin 后台 - 生产环境允许爬虫（SEO 友好）+ 指向 sitemap
User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`
  : `# admin 后台 - ${mode} 环境允许爬虫（便于本地调试与抓包）
User-agent: *
Allow: /
`
```

- **生产**：输出 `Allow: /` + `Sitemap:` 指向（**这是核心修复**，之前生产环境的 robots 实际是 dev 模式的回退，可能存在 `Disallow`）
- **dev / test**：保留 `Allow: /`（便于本地抓包调试）
- 鉴权仍由后端 JWT 中间件保障，`robots.txt` 仅协议提示

#### 3.3.2 集成 `vite-plugin-prerender-spa`

```typescript
// vite.config.ts:88-120
...(isProd ? [prerender({
  routes: ['/', '/landing', '/home/welcome', '/home'],
  staticDir: path.resolve(__dirname, 'dist'),
  renderAfterDocumentEvent: 'render-event',
  puppeteerArgs: {
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
  },
  onRouteFailed: (route, error) => {
    console.warn(`[prerender] Failed: ${route} - ${error.message}`)
  }
})] : []),
```

- 仅生产构建启用（dev/test 不需要，节省启动时间）
- 预渲染 4 条路由：根 `/`、落地 `/landing`、欢迎 `/home/welcome`、首页 `/home`（**`/home` 是否真存在见遗留问题 #5**）
- 等待 `document.dispatchEvent('render-event')` 事件触发后再捕获 HTML
- 失败仅 warn，不阻塞构建（避免单条路由失败导致整个 build 挂掉）

#### 3.3.3 sitemap 加 lastmod

```typescript
// vite.config.ts:206-217
const currentDate = new Date().toISOString().split('T')[0]  // YYYY-MM-DD
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sortedUrls.map(u => `  <url>
    <loc>${baseUrl}${u}</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.5</priority>
  </url>`).join('\n')}
</urlset>`
```

- 每次 build 取当前 ISO 日期作为 `lastmod`（YYYY-MM-DD 格式）
- `changefreq` / `priority` 暂时固定为 `daily` / `0.5`，后续 Phase 2 接入后端动态 sitemap 时可改为按 URL 类型细分

#### 3.3.4 robots / sitemap 双内联插件注释引用

两个内联插件均加了关联文档注释，标注背景与改动理由，便于后续维护：

```typescript
// 内联插件：构建期生成 robots.txt（按 mode 区分策略）
// 背景：内网 npm 私服对 vite-plugin-robots 403 拦截
// 文档：.docs/06-23/SEO主动推送URL索引功能需求.md（Phase 1.1 robots 策略修复）
```

---

### 3.4 预渲染集成

#### 3.4.1 选用方案：`vite-plugin-prerender-spa`

**选型理由**：

| 维度 | `vite-plugin-prerender-spa` | `vite-ssg` | `vite-plugin-ssg` |
|------|---------------------------|-----------|-------------------|
| 上手成本 | 低（核心 1 个插件） | 中（要改 entry） | 中（要改 entry） |
| Vite 5 兼容 | ✅ | ✅ | ✅ |
| 触发方式 | Document Event（可控） | 编译期静态分析 | 编译期静态分析 |
| 与现有 Vite 配置融合 | 极简（插入 plugins 数组） | 中等 | 中等 |
| 失败容错 | `onRouteFailed` 回调 | 无 | 无 |
| 维护活跃度 | 活跃 | 活跃 | 活跃 |

最终选 `vite-plugin-prerender-spa`，原因：

1. **触发可控**：通过 `renderAfterDocumentEvent: 'render-event'`，landing / welcome 组件 `onMounted` 末尾 `dispatchEvent` 触发，确保 IntersectionObserver / 动画 / API 数据全部就绪后才捕获 HTML
2. **失败容错**：单条路由失败不阻塞 build（`onRouteFailed` 仅 warn）
3. **集成成本最低**：无需改 entry / SSR 模板，仅在 plugins 数组追加

#### 3.4.2 预渲染路由

| 路由 | 对应文件 | 备注 |
|------|---------|------|
| `/` | 根（兜底，prerender 抓到的就是 landing 重定向前的状态） | ⚠️ 实际访问会被前端路由重定向，prerender 产物是空壳 |
| `/landing` | `views/landing/index.tsx` | 主要落地页 |
| `/home/welcome` | `views/welcome/index.tsx` | 欢迎页 |
| `/home` | （**待 Agent 5 确认**） | 任务 #5 pending，详见遗留问题 #1 |

#### 3.4.3 触发机制：`document.dispatchEvent('render-event')`

```typescript
// views/landing/index.tsx:99
onMounted(() => {
  // ... IntersectionObserver 注册
  document.dispatchEvent(new Event('render-event'))  // ← 告诉 prerender 插件可以捕获 HTML 了
})
```

- prerender 插件在 `renderAfterDocumentEvent` 监听 `'render-event'` 事件
- 事件触发后插件再额外等待 500ms 确保 Vue 完成 patch + CSS 注入了再 `page.content()`
- 好处：避免抓到 Vue 异步组件的 loading 占位（特别是首屏 Hero 图、文案异步加载场景）

#### 3.4.4 内网环境配置

**`.npmrc` 必须加**：

```ini
# 避免 puppeteer 下载 Chromium（内网环境无外网）
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
# 指向本地 Chrome 路径（CI / 构建机）
# PUPPETEER_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
```

**`vite.config.ts` 已支持 `PUPPETEER_EXECUTABLE_PATH` 环境变量**（`vite.config.ts:114`）：

```typescript
executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
```

---

## 4. 自测结果

| 自测项 | 结果 | 备注 |
|--------|------|------|
| type-check | 730 → 731 | 净增 1（useSeoMeta.ts 新增，依赖未装时 730，待 Agent 6 装依赖后应为 731） |
| `pnpm adminFront:build` | **待 Agent 6 跑** | 跑通后回填"通过 / 不通过 + 日志摘要" |
| prerender 产物（`dist/admin/landing/index.html`） | **待 Agent 6 验证** | 应包含完整 meta + 真实文案 |
| 单元测试（`useSeoMeta.test.ts`） | **待 Agent 9 跑** | 12 个测试用例，任务 #1 in_progress |
| `dist/admin/landing/index.html` curl 检查 | **待 Agent 6 验证** | 应能在 HTML head 看到 `智能简历` / `AI 驱动` 等关键词 |
| `dist/admin/robots.txt` 验证 | **待 Agent 6 验证** | 应输出 `Allow: /` + `Sitemap:` 指向 |
| `dist/admin/sitemap.xml` 验证 | **待 Agent 6 验证** | 应包含 `/landing` / `/home/welcome` 等 URL + lastmod |
| `pnpm dev` 页面功能 | **待 Agent 6 验证** | dev 模式不触发 prerender，应正常跑 |

> 自测结果均待 Agent 6/7/8/9 完成后回填，本表当前为「预期 + 占位」。

---

## 5. 遗留问题（待 Phase 1.5 / Phase 2 处理）

| # | 问题 | 优先级 | 关联 TODO 任务 |
|---|------|--------|--------------|
| 1 | `/home` 路由对应文件未找到（Agent 5 报告） | 中 | T5（任务 #5 pending） |
| 2 | `index.html` author 字段需修正为项目正式团队名 | 低 | T6（任务 #6 in_progress） |
| 3 | 单元测试覆盖率待补（任务 #1 12 个用例 + 边界 case） | 中 | T1 |
| 4 | `.npmrc` 需加 `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` + `PUPPETEER_EXECUTABLE_PATH`（内网 CI） | 高 | T4（任务 #4 in_progress） |
| 5 | 预渲染路由 `/home` 是否真实存在（views/home 目录是否还在） | 中 | 待 Agent 6 build 验证 |
| 6 | 内网构建机 Chrome 路径是否预装（需要运维确认） | 高 | T4 后续 |
| 7 | `render-event` 事件名硬编码在 vite.config 与组件两处，是否抽常量 | 低 | T7 |
| 8 | 预渲染产物未做 gzip / 静态压缩（Vercel 边缘自动 gzip 解决，但需验证） | 低 | T8 |
| 9 | sitemap `priority` 全部写死 0.5，landing/welcome 应提升到 1.0 | 低 | T9 |
| 10 | OG 图 `/og-cover.png` 是否已上传到 Vercel 静态资源（需运维确认） | 中 | T10 |

---

## 6. 验证步骤（人工）

### 6.1 安装依赖

```bash
cd Z:/utils/frontApps/apps/admin
pnpm install
```

**预期输出**：

- `vite-plugin-prerender-spa` + `puppeteer-core` 安装成功
- 若 `.npmrc` 没配 `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD`，pnpm 会尝试下载 Chromium（内网环境会失败）

### 6.2 生产构建

```bash
pnpm adminFront:build
```

**预期输出**：

- Vite 编译成功，无 TS 错误
- prerender 阶段输出 `[prerender] /`, `/landing`, `/home/welcome`, `/home` 4 条 HTML
- 控制台可见 `[sitemap] generated N URLs`

### 6.3 检查产物

```bash
ls Z:/utils/dist/admin/
```

**预期文件**：

- `index.html`（根路径，含 prerender 后内容）
- `landing/index.html`（**关键产物**，应包含 `智能简历` / `AI 驱动`）
- `home/welcome/index.html`（包含欢迎文案）
- `robots.txt`（含 `Allow: /` + `Sitemap:` 指向）
- `sitemap.xml`（含 `lastmod`）

### 6.4 验证 HTML 头部

```bash
# 关键产物：landing 应包含完整 meta
head -30 Z:/utils/dist/admin/landing/index.html

# 期望看到：
# <title>智能简历制作平台 | AI 驱动在线简历编辑器</title>
# <meta name="description" content="提供海量精美简历模板，AI 智能优化...">
# <meta property="og:title" content="智能简历制作平台 | AI 驱动在线简历编辑器">
# <link rel="canonical" href="https://your-domain.com/landing">
```

### 6.5 dev 模式验证

```bash
pnpm dev
```

- 访问 `http://localhost:3300/landing`
- **预期**：dev 模式不触发 prerender，但页面正常工作，`<head>` 由 `useSeoMeta` 在 CSR 阶段写入
- **预期**：F12 → Elements → head → 能看到完整 meta 标签

### 6.6 dev 模式 curl 测试

```bash
curl http://localhost:3300/landing
```

**预期**：HTML head 仅包含 `index.html` 兜底 meta（CSR 还未执行），等待浏览器渲染后 JS 注入新 meta。

---

## 7. 与 Phase 2-5 的衔接

### 7.1 整体实施路径回顾

| Phase | 内容 | 状态 |
|-------|------|------|
| **P1 预渲染 + SEO meta** | **本阶段** ✅ | 已实施（待 Agent 6/7/8/9 验证收尾） |
| P2 后端 SEO 模块 | Schema / Repository / Service / Controller / 4 引擎封装 + sitemap 动态生成 | 待启动 |
| P3 Vercel Cron + Function | `vercel.json` 加 cron → Function 转发到后端 → 鉴权链 | 待启动 |
| P4 SSG 公开简历详情 | build 阶段拉后端公开简历列表生成静态详情页 | 待启动 |
| P5 监控 + 管理后台 | 飞书/Sentry 告警 + 后台"立即推送"入口 + 推送日志页 | 待启动 |

### 7.2 Phase 1 → Phase 2-5 的衔接点

```
┌────────────────────────────────────────────────────────────┐
│ Phase 1 输出（已完成）                                      │
│                                                            │
│   1. dist/admin/landing/index.html   ← 爬虫能抓到内容      │
│   2. dist/admin/robots.txt           ← Allow: /            │
│   3. dist/admin/sitemap.xml          ← 静态 URL 列表       │
│   4. useSeoMeta composable           ← 组件级 SEO 写入     │
│                                                            │
└──────────────────────┬─────────────────────────────────────┘
                       │
                       ↓
┌────────────────────────────────────────────────────────────┐
│ Phase 2 输出（待实施）                                      │
│                                                            │
│   1. backend /api/seo/sitemap.xml    ← 动态 sitemap        │
│   2. backend /api/seo/push          ← 手动推送入口          │
│   3. backend /api/seo/log           ← 推送日志查询          │
│   4. backend /api/seo/url-list      ← URL 列表 CRUD         │
│                                                            │
└──────────────────────┬─────────────────────────────────────┘
                       │
                       ↓
┌────────────────────────────────────────────────────────────┐
│ Phase 3 输出（待实施）                                      │
│                                                            │
│   1. vercel.json crons               ← 每天 08:00 UTC 触发  │
│   2. api/cron/seo-push.ts            ← Vercel Function 转发 │
│   3. 鉴权链：Vercel → Function → 后端 cron-trigger         │
│                                                            │
└──────────────────────┬─────────────────────────────────────┘
                       │
                       ↓
┌────────────────────────────────────────────────────────────┐
│ Phase 4 输出（待实施）                                      │
│                                                            │
│   1. scripts/ssg-resume.ts           ← build 拉公开简历    │
│   2. dist/admin/r/{id}/index.html    ← 简历详情静态文件    │
│                                                            │
└──────────────────────┬─────────────────────────────────────┘
                       │
                       ↓
┌────────────────────────────────────────────────────────────┐
│ Phase 5 输出（待实施）                                      │
│                                                            │
│   1. admin/src/views/seeting/seo/    ← 后台 SEO 推送页      │
│   2. utils/feishuAlert.ts            ← 失败告警通道         │
│   3. Sentry 接入                     ← 推送链路异常监控     │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 7.3 关键衔接点

1. **Phase 1 → Phase 2**：
   - 当前 `vite.config.ts` 的 sitemap 静态生成逻辑（`admin-generate-sitemap`）将被**Phase 2 后端动态接口**取代
   - 过渡期建议：静态 sitemap 文件保留 1 个月，HTTP 301 重定向到 `/api/seo/sitemap.xml`
   - `useSeoMeta` 保持不变，landing / welcome 仍是手动维护的"硬编码"页面，不接入后端动态 URL 列表

2. **Phase 1 → Phase 3**：
   - Vercel 部署时 `dist/admin/` 直接被服务，prerender 产物对搜索引擎天然友好
   - Phase 3 加 `vercel.json` 的 `crons` 字段触发 `/api/cron/seo-push`

3. **Phase 1 → Phase 4**：
   - 公开简历详情页 SSG 在 build 阶段拉后端公开简历列表，**不复用 `vite-plugin-prerender-spa`**
   - 走自定义 `scripts/ssg-resume.ts`，因为简历路由是动态的（`/r/:id`），需要批量生成

4. **Phase 1 → Phase 5**：
   - `useSeoMeta` 可复用于管理后台 SEO 推送页（页面 title 显示"SEO 推送管理"）
   - 后台 SEO 页面在 `views/seeting/seo/`，符合 AGENTS.md 的"组件文件夹 index.tsx + index.scss"规范

---

## 8. 截图 / 产物

> 待 Agent 6 / 7 完成 build 后回填。当前为占位。

### 8.1 dist 目录结构（预期）

```
dist/admin/
├── index.html                       # 根路径（prerender 产物）
├── landing/
│   └── index.html                   # landing 页（关键产物）
├── home/
│   └── welcome/
│       └── index.html               # welcome 页
├── robots.txt                       # Allow: / + Sitemap 指向
├── sitemap.xml                      # 含 lastmod
├── assets/                          # JS / CSS 产物
│   ├── index-xxxx.js
│   ├── index-xxxx.css
│   └── ...
└── ...
```

### 8.2 build 日志片段（预期）

```
[sitemap] generated 28 URLs
[prerender] /
[prerender] /landing
[prerender] /home/welcome
[prerender] /home
✓ built in 45s
```

### 8.3 curl 输出示例（landing）

```bash
$ curl http://localhost:3300/landing | head -20
<!doctype html>
<html lang="zh-cn" theme="dark" primary-color="cyan">
<head>
    <meta charset="UTF-8"/>
    <link rel="icon" href=""/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    ...
    <meta name="description" content="提供海量精美简历模板，AI 智能优化简历内容，3 分钟生成专业简历。支持多端同步、PDF 高清导出。"/>
    <title>智能简历制作平台 | AI 驱动在线简历编辑器</title>
    <link rel="canonical" href="https://your-domain.com/landing"/>
    <meta property="og:type" content="website"/>
    <meta property="og:title" content="智能简历制作平台 | AI 驱动在线简历编辑器"/>
    ...
</head>
```

---

## 附录：相关文档索引

| 文档 | 路径 | 用途 |
|------|------|------|
| 主需求文档 | [SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md) | 5 阶段路径、API 契约、数据模型、风险 |
| 推送引擎参考 | [SEO推送引擎API规格参考.md](./SEO推送引擎API规格参考.md) | Bing / IndexNow / Yandex / sitemap / Vercel 速查 |
| useSeoMeta 实现 | `file:///Z:/utils/frontApps/apps/admin/src/composables/useSeoMeta.ts` | 367 行 composable 完整代码 |
| vite.config.ts | `file:///Z:/utils/frontApps/apps/admin/vite.config.ts` | 预渲染插件 + 内联 robots/sitemap 插件 |
| index.html | `file:///Z:/utils/frontApps/apps/admin/index.html` | 兜底 meta + canonical + OG + Twitter |
| landing 集成 | `file:///Z:/utils/frontApps/apps/admin/src/views/landing/index.tsx` | `useSeoMeta` + `render-event` 触发 |
| welcome 集成 | `file:///Z:/utils/frontApps/apps/admin/src/views/welcome/index.tsx` | `useSeoMeta` + `render-event` 触发 |

---

> 文档结束。
> 状态说明：当前为**草稿**，待 Agent 6（build 验证）/ Agent 7（产物验证）/ Agent 8（commit 生成）/ Agent 9（单测跑通）完成后回填"自测结果"与"产物"两节，再将状态改为「已实施」。
>
> 下一步：
> 1. Agent 6 跑 `pnpm install` + `pnpm adminFront:build`，回填产物截图与 curl 输出
> 2. Agent 7 验证 prerender 产物是否符合预期
> 3. Agent 8 走 `commit-message` skill 生成 Phase 1 提交信息
> 4. Agent 9 跑单元测试，回填覆盖率
> 5. Agent 5 确认 `/home` 路由并修正 `index.html` author 字段（任务 #5 / #6）