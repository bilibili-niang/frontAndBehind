# P5 SEO 多语言 URL 落地记录（2026-11-27）

> 承接 D4 决策（`.docs/11-25/admin多语言需求.md`）：`/en/` `/ja/` 前缀 + hreflang + sitemap 多语 alternates；无前缀 = zh-CN，保护既有中文收录。

## 1. 架构选择：可选语言段，不复制路由树

`vue-router` 支持 `:localePrefix(en|ja)?`，实测一条路由同时匹配 `/landing`、`/en/landing`、`/ja/landing`：

- `src/router/index.ts` 根路由 `path: '/:localePrefix(en|ja)?'`，`redirect` 回写前缀；
- `src/router/share-public.ts` → `/:localePrefix(en|ja)?/s/:urlHash`（SEO 优先公开页）；
- `/shares/*` 旧链兼容重定向同步支持前缀；
- `packages/core/src/router/index.ts` 的 `PUBLIC_PATHS` 判定前剥前缀——**不改会让语言前缀页被 core 守卫弹登录框**；
- `applyDocumentTitle` / `getRawRouteMeta` / `needRouteSkeleton` 一律用剥前缀后的 path——**不改会让 `menu.en.landing` 缺失回退中文、SEO meta 丢失**。

`src/locales/localeUrl.ts` 是纯字符串映射（不依赖 router/i18n 实例，无循环依赖），统一提供 `localeFromPath` / `stripLocalePrefix` / `withLocalePrefix` / `localeAlternates` / `OG_LOCALE`。

## 2. 语言与 URL 双向同步

- 检测链：`URL 前缀 → localStorage → navigator → zh-CN`。带前缀外链落地页以 URL 为准，不受本地旧偏好覆盖；无前缀保持原链路。
- 切语言时：`i18n.locale` watcher 重算标题/SEO head，并把当前 path 换到目标语言前缀（zh 去前缀）。
- 前缀保持：从带前缀页点站内链接时守卫补回前缀，避免多语链掉回中文 URL；"切回中文"那次 replace 由 `suppressPrefixRestore` 显式放行，防循环。
- `share-public` 的返回首页也走 `withLocalePrefix`。

## 3. SEO head

- 路由守卫全局注入三语 `<link rel="alternate" hreflang>`（覆盖全部页面，含工具页），按 hreflang 去重；`og:locale` 按当前语言写 `zh_CN` / `en_US` / `ja_JP`。
- `useSeoMeta` 新增 `alternates` 选项；未传时按 `url` 自动生成三语；canonical 自动加当前语言前缀；`locale` 默认值改为按 i18n locale 映射。alternates 卸载不还原（守卫全局托管，避免两套逻辑互相踩踏）。
- 多语标题/描述：landing / welcome / share detail / share work / blog detail / share-public 全部接 `t()`；`common.seo` 新增 14 键×3 语、`sharePublic.public` 7 键×3 语、`sharePublic.blog` 14 键×3 语。share-public 此前完全没有 head 文案与 i18n，本批补齐。
- 顺带清掉 blog/detail 既有 15 处 JSXText 中文债务（CRLF 文件锚点必须用 `\r\n`，见 §5）。

## 4. sitemap / 推送 / 预渲染

- `SeoSitemapService.buildSitemapXmlFor`：每个逻辑页输出 3 个 `<url>`（zh 无前缀、en `/en`、ja `/ja`），每份带三条 `<xhtml:link rel="alternate">`，`urlset` 加 `xmlns:xhtml`；根路径多语形态直接指向 `/en/landing` / `/ja/landing`，避免 sitemap 收录重定向链。
- `SeoCronService.collectUrlsBySite` 同源扩三语 URL 推送。
- `vite.config.ts` prerender routes 增 `/en/landing`、`/en/home/welcome`、`/ja/landing`、`/ja/home/welcome`（不预渲染 `/en`、`/ja` 重定向壳）。

## 5. 验证与已知边界

**门禁**：前端 typecheck 0、前端改动文件 ESLint 0、后端 typecheck 0、51 个被用 key×3 语零缺失、三语 JSON 全部 `JSON.parse` 通过、前端生产构建通过。

**程序化验证**（脚本在 `.log/2026-11-27/`）：
- `verify-p5-localeurl.ts`：15 项 URL 解析/剥前缀/白名单口径断言全 PASS；
- `verify-p5-sitemap.ts`：8 项 sitemap 三语输出断言全 PASS。

**已知边界**（非本批阻塞）：
1. 菜单树仍产出无前缀 path；从 `/en/admin/...` 点侧边菜单会回到无前缀路径（语言状态仍为 en）。管理页 `noindex`，不影响 SEO 收录链；公开页内部链接由守卫的前缀保持逻辑覆盖。
2. `vite-plugin-seo-host.ts` 与 `functions/_middleware.js` 仍把 canonical/og:url 改写为站点根（既有行为，与 P5 无关）；页面级 `useSeoMeta` 在运行时会覆盖，静态 prerender HTML 的精确 canonical 需在后续单独治理。
3. `utils/*.ts` Literal 盲区与数据字典翻译仍属可选后续。
