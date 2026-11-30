# SEO 双域名推送与收录改造

## Context（为什么做）

用户要求把项目的**两个域名都进行 SEO 推送**：`www.fight4beauty.com`（Vercel）与 `zandian.fight4beauty.com`（Cloudflare Pages 自定义域），且**两站各自独立收录**；同时补齐百度与 Google GSC 通道；并放行 zandian 站被 Cloudflare 挑战页拦截的 `/sitemap.xml`。

探索结论（2026-11-20 生产实测）：

- **推送链路真实在跑但只有一个引擎**：`cron_job`「SEO 推送（seoPush）（工作流 1:1 复刻）」`enabled=1`、`0 6 * * *` → `workflow_definition #23`（`start → seoCollectUrls → seoPushEngines → output`），节点 `engines` 只配 `indexnow`。`seo_push_log` 24 行：indexnow 9 次全绿（11-19 ok=16708/fail=0）、google_sitemap 13 次恒 fail（Google ping 2023 废弃）、bing/yandex 各 1 次无 key 必 fail、**baidu 0 次**（`BAIDU_PUSH_TOKEN` 空）。旧 `seoPush` 内置任务 `enabled=0`。
- **两站 canonical 全部指向 www**：`index.html` 硬编码 `<link rel="canonical" href="https://www.fight4beauty.com/">`、`og:url`、`og:image`、`twitter:image`。`useSeoMeta` 的 `url` 传的是**相对路径**（`/landing`、`/share/detail/:id`），canonical 写成相对 URL 本身就是错的。
- **sitemap 单值**：`SeoSitemapService.resolveSiteBase()` / `SeoCronService.resolveBaseUrl()` 都读单一 `PUBLIC_BASE_URL`，`<loc>` 只出 www。
- **robots 单值**：`SeoProtocolController.robots` 只声明一个 `Sitemap: ${PUBLIC_BASE_URL}/sitemap.xml`。
- **`og-cover.png` 是坏的**：线上返回的是 `index.html`（SPA 回退），仓库无此文件。
- **`www.fight4beauty.com/sitemap.xml` 当前 500**：`frontApps/vercel.json` 的 `/sitemap.xml → /api/sitemap.xml` rewrite 走 Vercel 代理函数（`frontApps/api/[...path].js`，默认 `BACKEND_TARGET=http://122.51.117.18:30033`），实测 16s 超时返回「代理请求失败」——10-18 把 `VITE_APP_BASE_API` 切到 CF Tunnel 直连后这条链路已断。robots.txt 声明的 sitemap 地址目前抓不到。
- **zandian 站 `/sitemap.xml` 被 CF 挑战页 403**：管理域开了 Bot Fight Mode，`/robots.txt` 走 302 到 api 域所以正常。
- **今天 13:41 有一笔已推送但生产未部署的提交** `d502bc9df`（sitemap 改读 `cron_config` 物化快照 + `dataClean` 刷新）。生产 `cron_config` 63 行中**尚无 `sitemap_snapshot`**，容器仍在跑旧代码。**双域名改造必须建立在这笔提交之上。**
- admin 无 SEO 管理页面；工作流画布经现有节点表单可配 `engines`。

目标结果：两站各自有正确 canonical/robots/sitemap，每日推送对两站各自全量推送，百度与 Google 通道补齐，zandian 站 sitemap 可被抓取。

## 用户已拍板的决策

| 决策点 | 选择 |
|---|---|
| 推送口径 | www + zandian **两站各自独立收录**（非镜像） |
| canonical 机制 | **后端/构建期按 Host 动态**（vite `transformIndexHtml` 按请求 Host 重写） |
| sitemap 口径 | **按 Host 分别输出**（两份快照，各域 `<loc>` 用本域） |
| og-cover.png | **补一张 1200×630 OG 分享图** |
| P0 止血 | 先把 `www/sitemap.xml` 从 500 改为 302 到 api 域 |
| 百度 + Google | 都补，我给步骤、用户本人登录平台操作 |
| zandian CF 拦截 | 要放行（我给 WAF/Bot Fight Mode 规则，用户在 CF 控制台操作） |

## 实施计划

### P0 · 止血（独立小改，先恢复 www 的 sitemap 可抓）

改 `frontApps/vercel.json`（Vercel 部署根，实际生效的是这份；根 `vercel.json` 是历史副本，需同步）：

1. `/sitemap.xml` 的 rewrite 由 `/api/sitemap.xml`（走坏掉的 Vercel 代理）改为 **302 到 `https://api.fight4beauty.com/sitemap.xml`**——与同文件 `/robots.txt`、`/upload/*` 已有的外域 302 先例一致，api 域经 CF Tunnel 正常。
2. 删除 `frontApps/vercel.json` 里指向 `/api/cron/seo-push?type=all` 的死 `crons`（无鉴权每日空跑，`10-22` 已在根 vercel.json 清理过，这份漏了）。

不改业务逻辑，部署后 `www/sitemap.xml` 即恢复 200。

### P1 · 双域名 canonical（前端）

**新增** `frontApps/apps/admin/vite-plugin-seo-host.ts`：`transformIndexHtml` 插件，按请求 `Host` 把 `index.html` 里的 `canonical` / `og:url` / `og:image` / `twitter:image` 重写为**当前站点绝对地址**。映射表两域：

- `www.fight4beauty.com` → `https://www.fight4beauty.com`
- `zandian.fight4beauty.com` → `https://zandian.fight4beauty.com`

在 `frontApps/apps/admin/vite.config.ts` 的 `plugins` 中注册（dev 与 build 同时生效，CF Pages 与 Vercel 两站共用同一份构建产物）。

**改** `frontApps/apps/admin/src/composables/useSeoMeta.ts`：`options.url` 为相对路径时补全为 `location.origin + url`（现在 `/landing` 写进 canonical 是相对路径，两站下都错）。改动点在 `buildSpecs` 里 canonical link 与 `og:url` 两处。

**改** `frontApps/apps/admin/index.html`：`og:image` / `twitter:image` 改为相对路径 `/og-cover.png`（由 P1 插件按 Host 补绝对域名），避免硬编码 www 导致 zandian 站分享图指向他站。

**新增** `frontApps/apps/admin/public/og-cover.png`：1200×630 OG 分享图（复用站内品牌色 `#06b6d4`，标题「攒点工具 | 资源分享社区」+ 副标语）。

### P2 · 双域名 sitemap / robots（后端）

**改** `backend/.../service/Share/SeoSitemapService.ts`：

- 新增 `resolveSiteBases()`：读 `PUBLIC_BASE_URL`（www，兜底失败不输出占位域名）+ `PUBLIC_BASE_URL_SECONDARY`（zandian，可选），返回两域。
- `buildSitemapXml()` 生成**两份** XML（各域 `<loc>` 用本域），快照 key 由 `sitemap_snapshot` 改为按域两份：`sitemap_snapshot:<host>`。
- `getSitemapXml(host)` 按请求 Host 读对应快照；快照不存在时回退实时生成并写入。
- **保留** `STATIC_PATHS` 导出（`SeoCronService.collectUrls` 同源引用）。

⚠️ 这会与今天那笔未部署的 `d502bc9df`（单份 `sitemap_snapshot`）叠加——**实现时以本方案的按域两份为准**，`d502bc9df` 的 `refreshSitemapSnapshot()` 改为刷新两份。

**改** `backend/.../controller/Share/SeoSitemapController.ts`：把 `ctx.host`（含端口需剥离）传给 `getSitemapXml(host)`。

**改** `backend/.../controller/SeoProtocolController/index.ts` 的 `robots`：`Sitemap:` 按 `ctx.host` 输出对应域（两域都声明自己的 sitemap）；去掉 `|| 'https://fight4beauty.com'` 的占位兜底（对齐「禁止兜底」铁律，缺失即整体失败）。

**改** `backend/.../cron/jobs/dataClean.job.ts` + `service/DataCleanService.ts`：`refreshSitemapSnapshot()` 刷新两份快照。

**改** `backend/apps/crossPlatformBackend/.env` + `.env.example`：补 `PUBLIC_BASE_URL_SECONDARY=https://zandian.fight4beauty.com`。生产服务器 `.env.production` 需同步（SSH 操作，见验证节）。

### P3 · 双域名推送（后端）

**改** `backend/.../service/SeoCronService/index.ts`：

- `resolveBaseUrl()` → `resolveSiteBases()`（同 P2，两域）。
- `collectUrls()` 改为返回**按域分组**的 URL 列表（`Record<host, string[]>`），或返回 `{ host, urls }[]`。
- `pushUrls()` 支持按域分组推送：每个域独立走一遍引擎循环（限流 `acquireSlot` 按引擎维度已够，无需改）。
- IndexNow 的 `host` 参数按域传（`pushToIndexNow(key, keyLocation, host, urls)`），`INDEXNOW_KEY_LOCATION` 改为按域生成（`https://<host>/<key>.txt`）。
- 百度 `pushToBaidu(site, token, urls)` 的 `site` 按域传。
- `google_sitemap` 引擎：Google ping 端点已废弃，**从默认引擎清单移除**（保留函数但不再默认推送，避免每日恒 fail 刷日志）。

**改** `backend/.../service/Workflow/nodes/seoPushEngines.ts`：适配按域分组的入参形态（上游 `seoCollectUrls` 输出变为分组结构）。

**改** `backend/.../service/Workflow/nodes/seoCollectUrls.ts`：输出改为按域分组。

**生产数据变更**：`workflow_definition id=23` 的 `seoPushEngines.engines` 由 `indexnow` 改为 `indexnow,baidu`（百度 token 到位后生效；未到位时 baidu 引擎返回 fail 不影响 indexnow，且 `sum(ok)>0` 不会误判失败）。**改库前先 `SELECT` 备份节点 JSON 到 `.temp/seo-audit/`**（沿用 11-13 先例）。

### P4 · 百度 + Google GSC（用户提供凭证，我给步骤）

**百度**：登录 [ziyuan.baidu.com](https://ziyuan.baidu.com) → 站点管理 → 普通收录 → API 推送 → 取 token。token 发我后填服务器 `.env.production` 的 `BAIDU_PUSH_TOKEN=` 并 `docker restart admin-prod`。注意：**「快速收录」有站点质量权限门槛**，新站可能拿不到；拿不到则百度只能靠 sitemap 兜底（robots 已声明）。

**Google GSC**：登录 [search.google.com/search-console](https://search.google.com/search-console) → 分别添加两个资源（网址前缀 `https://www.fight4beauty.com/` 与 `https://zandian.fight4beauty.com/`）→ 各选「HTML 文件」验证，下载两个验证文件发我落到 `frontApps/apps/admin/public/` → 部署后各自点验证 → 验证通过后在各自「站点地图」提交 `https://<域名>/sitemap.xml`。

### P5 · zandian 站 CF 放行（用户在 CF 控制台操作，我给规则）

`zandian.fight4beauty.com` 是 Cloudflare 管理域（自定义域接到 `zandian` Pages 项目），Bot Fight Mode 对爬虫返回挑战页。需放行的路径（给 CF WAF 自定义规则，Action = **Skip**，跳过所有安全产品）：

- `/sitemap.xml`
- `/robots.txt`
- `/9b949d93800e0e4a95a9fcb5489001c9.txt`（IndexNow key 文件）
- `/baidu_verify_codeva-qEImOcjtmq.html`（百度验证文件）

同时在 CF「Security → Bots」把 Bot Fight Mode 对这些路径关闭，或整体调低（若整体关闭会影响防护，建议只加 Skip 规则）。

## 关键文件清单

| 类型 | 文件 |
|---|---|
| 新增 | `frontApps/apps/admin/vite-plugin-seo-host.ts` |
| 新增 | `frontApps/apps/admin/public/og-cover.png` |
| 改 | `frontApps/apps/admin/vite.config.ts`（注册插件） |
| 改 | `frontApps/apps/admin/index.html`（og:image/twitter:image 改相对路径） |
| 改 | `frontApps/apps/admin/src/composables/useSeoMeta.ts`（url 补绝对） |
| 改 | `frontApps/vercel.json`（sitemap 302 + 删死 crons） |
| 改 | `vercel.json`（同步） |
| 改 | `backend/.../service/Share/SeoSitemapService.ts`（按域两份快照） |
| 改 | `backend/.../controller/Share/SeoSitemapController.ts`（传 host） |
| 改 | `backend/.../controller/SeoProtocolController/index.ts`（robots 按域） |
| 改 | `backend/.../service/SeoCronService/index.ts`（按域收集与推送） |
| 改 | `backend/.../service/Workflow/nodes/{seoCollectUrls,seoPushEngines}.ts` |
| 改 | `backend/.../cron/jobs/dataClean.job.ts` + `service/DataCleanService.ts` |
| 改 | `backend/apps/crossPlatformBackend/.env` + `.env.example` |
| 生产变更 | `workflow_definition id=23` 的 `engines`（改库前备份） |
| 生产变更 | 服务器 `.env.production` 补 `PUBLIC_BASE_URL_SECONDARY` |
| 文档 | `.docs/11-20/SEO双域名推送与收录改造.md`（按 `docs-convention` 模板） |

## 复用的既有实现

- `SeoSitemapService.STATIC_PATHS`（已 export，`SeoCronService.collectUrls` 同源引用）——保持单一数据源，改一处两处生效
- `utils/seo/engines/*` 的 5 个引擎封装 + `rateLimiter.acquireSlot` + `retry.withRetry`——按域推送只是多传 host 参数，不改引擎内部
- `CronConfigRepository.getJson/setJson`——按域两份快照沿用同一 KV 机制
- `vercel.json` 已有的外域 302 先例（`/robots.txt`、`/upload/*`）——P0 止血直接照抄
- `vite-plugin-permission-collect.ts`——同为 `vite.config.ts` 内联插件的既有范例，新插件按同款写法

## 验证（端到端）

**P0 部署后**：
- `curl -sI https://www.fight4beauty.com/sitemap.xml` → 302 到 `https://api.fight4beauty.com/sitemap.xml`，跟随后 200 + `<url>` 数 > 0
- `curl -s https://www.fight4beauty.com/robots.txt` → 含 `Sitemap:` 声明

**P1 部署后**（CF Pages 与 Vercel 各验一次）：
- `curl -s https://www.fight4beauty.com/ | grep canonical` → `https://www.fight4beauty.com/`
- `curl -s https://zandian.fight4beauty.com/ | grep canonical` → `https://zandian.fight4beauty.com/`
- 两站 `/og-cover.png` → 200 + `image/png`
- 两站 `/share/detail/<某id>` 页源码 canonical → 本域绝对地址（需浏览器跑 JS，用 Playwright 抓）
- `pnpm adminFront:typecheck` 保持 0 错误

**P2 部署后**：
- `curl -s https://api.fight4beauty.com/sitemap.xml` → `<loc>` 全为 `www.fight4beauty.com`
- 用 `Host: zandian.fight4beauty.com` 请求 api 域（或经 zandian 站）→ `<loc>` 全为 `zandian.fight4beauty.com`
- 两站 robots.txt 的 `Sitemap:` 各指本域
- `pnpm adminBackend:typecheck` 0 错误；后端 `tsc` 通过（11-13 事故先例：类型错误会让容器启动即挂死）

**P3 部署后**：
- 手动触发 workflow #23 一次 → `seo_push_log` 新增两域各一条 `indexnow` 行，`urlCount` 各约 1.7 万，`fail=0`
- 观察次日 cron（`0 6 * * *`）自动推送结果
- 全引擎 0 成功时 `workflow_run.status=failed` + 站内信（11-13 已建立的语义保持）

**P4**：百度 token 填入后触发一次 → `seo_push_log` 出现 `engine=baidu` 行且 `ok>0`；GSC 两资源验证通过 + sitemap 提交成功。

**P5**：`curl -sI https://zandian.fight4beauty.com/sitemap.xml` → 302 到 api 域，跟随后 200（不再 403 挑战页）。

## 风险

| 等级 | 风险 | 应对 |
|---|---|---|
| **P0** | 后端类型错误 → 容器启动即编译挂死（10-26 事故先例） | push 前强制过 `pnpm adminBackend:typecheck` |
| **P0** | `workflow_definition #23` 改库影响每日任务 | 先 `SELECT` 备份节点 JSON 到 `.temp/seo-audit/`，单行 UPDATE，改后触发一次验证；原值可原样写回 |
| **P1** | 与今天未部署的 `d502bc9df`（单份 sitemap 快照）叠加冲突 | 以本方案按域两份为准，`refreshSitemapSnapshot()` 一并改为刷新两份；部署顺序上 P2 覆盖该提交 |
| **P1** | 两站内容完全相同 → 搜索引擎判重复内容互相稀释 | 这是「各自独立收录」的固有代价；canonical 已各指本域，靠 sitemap 与推送分别声明。若后续收录效果差，可回退为 www 主 + zandian 镜像 |
| P1 | vite 插件改 index.html 影响 prerender / SSG | 插件只改 4 个 meta/link 属性值，不动结构；`prerender` 仅覆盖 `/`、`/landing`、`/home/welcome` 三路由且 Vercel 环境跳过 |
| P2 | 快照按域两份后 `cron_config` 体积翻倍 | 单份约 1.5MB（14452 条 × ~100B），两份约 3MB，`cron_config` 无体积上限，可接受 |
| P2 | 百度「快速收录」权限门槛拿不到 token | 预期内；引擎代码已就绪，拿不到则百度仅靠 sitemap 兜底 |
| P2 | Google ping 引擎废弃导致日志恒 fail | 本方案从默认引擎清单移除 `google_sitemap`，GSC 走人工提交 sitemap |

## 不在本次范围

- `seo_url_list` 表 0 行、`getActiveUrls` 机制闲置的去留（沿用 11-13 遗留待办）
- sitemap 超 5 万 URL 的分片方案（当前 14452 条未触及上限）
- 前端 SEO 管理页面（admin 无此页，维持现状）
- `zandian-d4p.pages.dev`（CF Pages 默认域，用户明确不在推送范围）
