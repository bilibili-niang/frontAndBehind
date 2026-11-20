# SEO 双域名推送与收录改造

> 日期：2026-11-20
> 作者：ZCode（AI）
> 状态：代码与生产数据变更已实施，部署与第三方平台操作待跟进
> 关联：[../10-22/SEO推送配置实施记录.md](../10-22/SEO推送配置实施记录.md)、[../11-13/SEO推送零效与日志断更修复需求.md](../11-13/SEO推送零效与日志断更修复需求.md)

## 1. 背景

用户要求「把项目的两个域名都进行推送」，并明确两个域名是 **`www.fight4beauty.com`（Vercel）** 与
**`zandian.fight4beauty.com`（Cloudflare Pages 自定义域）**，口径为**两站各自独立收录**（非镜像）；
同时补齐百度与 Google GSC 通道，并放行 zandian 站被 Cloudflare 挑战页拦截的 `/sitemap.xml`。

2026-11-20 生产库与线上实测发现的现状：

| # | 现状 | 证据 |
|---|------|------|
| 1 | 每日推送真实在跑，但**只有一个引擎** | `cron_job`「SEO 推送（seoPush）（工作流 1:1 复刻）」`enabled=1`、`0 6 * * *` → `workflow_definition #23`，节点 `engines` 只配 `indexnow` |
| 2 | `seo_push_log` 24 行：indexnow 9 次全绿、google_sitemap 13 次恒 fail、bing/yandex 各 1 次无 key 必 fail、**baidu 0 次** | 11-19 indexnow `ok=16708/fail=0`；`BAIDU_PUSH_TOKEN` 空 |
| 3 | 两站 canonical 全部指向 www | `index.html` 硬编码 `<link rel="canonical" href="https://www.fight4beauty.com/">`、`og:url`、`og:image`、`twitter:image` |
| 4 | `useSeoMeta` 的 `url` 传相对路径 | `views/landing` 传 `/landing`、`views/share/detail` 传 `/share/detail/:id`，canonical 写成相对 URL 本身即错 |
| 5 | sitemap / robots 单值 | `SeoSitemapService.resolveSiteBase()` 与 `SeoCronService.resolveBaseUrl()` 都读单一 `PUBLIC_BASE_URL` |
| 6 | `og-cover.png` 是坏的 | 线上返回 `index.html`（SPA 回退），仓库无此文件 |
| 7 | **`www.fight4beauty.com/sitemap.xml` 当前 500** | `frontApps/vercel.json` 的 `/sitemap.xml → /api/sitemap.xml` rewrite 走 Vercel 代理函数，实测 16s 超时返回「代理请求失败」——10-18 把 `VITE_APP_BASE_API` 切到 CF Tunnel 直连后该链路已断 |
| 8 | zandian 站 `/sitemap.xml` 被 CF 挑战页 403 | 管理域开了 Bot Fight Mode；`/robots.txt` 走 302 到 api 域所以正常 |
| 9 | 今天 13:41 有一笔已推送但生产未部署的提交 `d502bc9df` | sitemap 改读 `cron_config` 物化快照；生产 `cron_config` 63 行中尚无 `sitemap_snapshot` |

## 2. 目标

1. **两站各自独立收录**：`www` 与 `zandian` 各自有正确的 canonical / robots / sitemap，每日推送对两站各自全量推送。
2. **止血**：`www/sitemap.xml` 从 500 恢复可抓（robots.txt 声明的地址目前是坏的）。
3. **通道补齐**：百度（token 到位即生效）与 Google GSC（人工提交 sitemap）两条通道就绪。

## 3. 范围

### 包含

| # | 改动 | 位置 |
|---|------|------|
| 1 | `/sitemap.xml` 由走 Vercel 代理改为 302 到 api 域；删除指向 `/api/cron/seo-push` 的死 `crons` | `frontApps/vercel.json` + 根 `vercel.json` |
| 2 | 新增按 Host 重写 index.html 站点级 SEO 标签的 vite 插件（dev）+ CF Pages Function（生产） | `frontApps/apps/admin/vite-plugin-seo-host.ts`（新增）+ `vite.config.ts` 注册；仓库根 `functions/_middleware.js`（新增） |
| 3 | `og:image` / `twitter:image` 改相对路径（由插件按 Host 补绝对） | `frontApps/apps/admin/index.html` |
| 4 | `useSeoMeta` 的 `url` 相对路径补全为 `location.origin` 绝对地址 | `src/composables/useSeoMeta.ts` |
| 5 | 补 OG 分享图 1200×630 | `frontApps/apps/admin/public/og-cover.png`（新增） |
| 6 | sitemap 按请求 Host 输出对应站点，快照按站点分两份 | `service/Share/SeoSitemapService.ts` + `controller/Share/SeoSitemapController.ts` |
| 7 | robots.txt 按请求 Host 声明本站 sitemap，去掉占位域名兜底 | `controller/SeoProtocolController/index.ts` |
| 8 | 推送按站点分组（两站各推一遍），引擎按站点传 host/site | `service/SeoCronService/index.ts` |
| 9 | 工作流节点适配按域分组（`urls` → `siteGroups`） | `service/Workflow/nodes/{seoCollectUrls,seoPushEngines}.ts` |
| 10 | 默认引擎清单移除 `google_sitemap`（端点 2023 废弃恒 fail） | `cron/jobs/seoPush.job.ts` + `controller/SeoController/{index,type}.ts` |
| 11 | `.env` / `.env.example` 补 `PUBLIC_BASE_URL_SECONDARY` | `backend/apps/crossPlatformBackend/.env*` |
| 12 | 生产 `workflow_definition #23` 节点迁移 | 生产库（已备份后执行） |

### 不包含

- `seo_url_list` 表 0 行、`getActiveUrls` 机制闲置的去留（沿用 11-13 遗留待办）
- sitemap 超 5 万 URL 的分片方案（当前 14452 条未触及上限）
- 前端 SEO 管理页面（admin 无此页，维持现状）
- `zandian-d4p.pages.dev`（CF Pages 默认域，用户明确不在推送范围）

### 后续（需用户本人操作）

- 百度「快速收录」API token（登录 ziyuan.baidu.com 取）
- Google Search Console 两资源验证 + 各自提交 sitemap
- Cloudflare WAF 放行 zandian 站的 `/sitemap.xml`、`/robots.txt`、IndexNow key 文件、百度验证文件
- 服务器 `.env.production` 补 `PUBLIC_BASE_URL_SECONDARY`

## 4. 用户故事

```
作为 站长
我想要 www 与 zandian 两个域名都被搜索引擎各自收录
以便 任一站点被访问/被收录都能带来流量，且互不压制

作为 排障者
我想要 robots.txt 与 sitemap.xml 按请求域名给出本站地址
以便 两站的收录声明互不串味
```

## 5. UI/UX

无界面改动。前端仅改 index.html 的 4 个 meta/link 属性值与 OG 分享图。

## 6. API 契约

无接口形状变更。行为变化：

| 接口/触发 | 变化前 | 变化后 |
|----------|--------|--------|
| `GET /robots.txt` | 固定声明 `PUBLIC_BASE_URL` 一个 Sitemap | 按 `ctx.host` 声明本站 Sitemap；`PUBLIC_BASE_URL` 缺失时返回 Disallow 空协议（不输出占位域名） |
| `GET /api/sitemap.xml` | 单份 XML，`<loc>` 全为 www | 按 `ctx.host` 输出对应站点的 XML（快照 `sitemap_snapshot:<host>` 分两份） |
| `POST /api/seo/push` | 推 www 一份 | 逐站点各推一遍（`totalUrls` 为两站合计） |
| 工作流 `#23` 运行 | `seoPushEngines` 入参 `urls`（平铺） | 入参 `siteGroups`（按站点分组）；`engines` = `indexnow,baidu` |
| `GET /api/seo/log` | 每引擎一条 | 每「站点 × 引擎」一条（`urlCount` 为该站点条数） |

## 7. 数据模型

无新增表、无新增列。

- `cron_config` 新增两行快照：`sitemap_snapshot:www.fight4beauty.com`、`sitemap_snapshot:zandian.fight4beauty.com`
  （单份约 1.5MB，两份约 3MB；`cron_config` 无体积上限）
- 生产 `workflow_definition id=23` 的 `nodes` JSON：`seoPushEngines` 节点 `config.urls` → `config.siteGroups`，
  `config.engines` → `indexnow,baidu`（原值已备份 `.temp/seo-audit/workflow-23-backup.json`）

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| `PUBLIC_BASE_URL` 缺失 | `resolveSiteBases()` 抛错 → sitemap 返回空 urlset、推送中止（**不输出占位域名**） |
| `PUBLIC_BASE_URL_SECONDARY` 未配置 | 只有主站一份 sitemap 与推送（向后兼容） |
| 请求 Host 不在两站列表（api 域 / localhost / 预览域名） | 归主站（与前端插件同口径） |
| sitemap 快照不存在（首次部署） | 同步生成一次并写入，不阻塞响应 |
| 引擎全失败（`sum(ok)=0`） | 工作流步骤 `failed` + 站内信（11-13 已建立语义保持） |
| 部分站点推送失败、另一站成功 | 步骤成功（`sum(ok)>0`），失败站点落 `seo_push_log.errorMsg` |
| 两站内容完全相同 | 搜索引擎可能判重复内容——这是「各自独立收录」的固有代价；canonical 已各指本域 |

## 9. 风险

| 等级 | 风险 | 应对 |
|---|------|------|
| **P0** | 后端类型错误 → 容器启动即编译挂死（10-26 事故先例） | push 前强制过 `tsc --noEmit`（本次已过，仅剩 2 个 Quiz 域既有错误，与本次无关） |
| **P0** | `workflow_definition #23` 改库影响每日任务 | 改前已备份 `.temp/seo-audit/workflow-23-backup.json`，单行 UPDATE，回读确认 |
| **P1** | 与今天未部署的 `d502bc9df`（单份 sitemap 快照）叠加 | 以本方案按域两份为准，`refreshSitemapSnapshot()` 已改为刷新两份 |
| **P1** | vite 插件改 index.html 影响 prerender / SSG | 插件只改 4 个属性值不动结构；dev 实测两 Host 的 HTML 仅差这 4 行，script 数量一致、结尾完好 |
| P1 | 两站内容相同互相稀释权重 | canonical 各指本域 + sitemap/推送分别声明；若后续收录差可回退为 www 主 + zandian 镜像 |
| P2 | 百度「快速收录」权限门槛拿不到 token | 预期内；引擎代码已就绪，拿不到则百度仅靠 sitemap 兜底 |
| P2 | zandian 是新域名，IndexNow 站点验证未完成 → 推送被拒 | 实测 `SiteVerificationNotCompleted`；key 文件两站均 200 且内容正确，验证属 IndexNow 侧异步过程（几小时~几天），过渡期失败不影响 www 推送（两站独立落日志） |
| P2 | 快照两份后 `cron_config` 体积翻倍 | 约 3MB，可接受 |

## 10. 验收标准

### 已完成（本地/生产实测）

- [x] 后端 `tsc --noEmit` 无新增错误（仅剩 Quiz 域 2 个既有错误，`git stash` 对照确认与本次无关）
- [x] 前端 `vue-tsc --build --force` 0 错误
- [x] 前端 `eslint` 改动文件 0 错误
- [x] 逻辑验证 20 项断言全过（`.temp/seo-audit/verify-rewrite.mts`）
- [x] dev 实测：`Host: zandian` → canonical/og:url/og:image/twitter:image 全指 zandian；`Host: www` → 全指 www；`Host: localhost` → 回退 www
- [x] dev 实测：两 Host 的 HTML 仅差 4 个属性值，script 标签数量一致、`</html>` 完好
- [x] dev 实测：`/og-cover.png` 200 + `image/png`（49555B）
- [x] 生产 `workflow_definition #23` 已迁移并回读确认（`config.siteGroups={{a.siteGroups}}`、`engines=indexnow,baidu`），原值已备份
- [x] 服务器 `.env.production` 已补 `PUBLIC_BASE_URL_SECONDARY`（备份 `.env.production.bak-2026-11-20T07-02-41-036Z`），容器已重启
- [x] 生产部署后实测：`api.fight4beauty.com/robots.txt` 按 Host 输出（zandian → zandian、www → www、api 回退主站）
- [x] 生产部署后实测：`/sitemap.xml` 按 Host 输出两份（各 45870 条，`<loc>` 零串味）
- [x] `www.fight4beauty.com/sitemap.xml` 已恢复 200（45870 条），P0 止血生效
- [x] CF Pages Function 逻辑验证 16 项断言全过（`.temp/seo-audit/verify-cf-function.mjs`）
- [x] CF Pages 部署后实测：`zandian.fight4beauty.com` canonical/og:url/og:image 全指本域；`zandian-d4p.pages.dev`（默认域，不在推送范围）回退 www
- [x] `zandian.fight4beauty.com/sitemap.xml` → 302 到 api 域（CF 放行后）
- [x] 手动触发 workflow #23 → `seo_push_log` 新增 **4 条**（2 站 × 2 引擎）：
      - www indexnow `ok=16522 fail=0` ✅ 全量成功
      - www baidu `fail`（`BAIDU_PUSH_TOKEN is empty`，预期）
      - zandian indexnow `fail=10000`，`SiteVerificationNotCompleted`（**新域名 IndexNow 站点验证过渡态**，见下）
      - zandian baidu `fail`（token 空，预期）
- [x] IndexNow key 文件两站均 200 且内容正确（`9b949d93800e0e4a95a9fcb5489001c9`）

### 待部署后验证

- [ ] zandian 站 IndexNow 站点验证完成后，推送转为 `ok=16522 fail=0`（当前 `SiteVerificationNotCompleted`，新域名过渡态）
- [ ] 次日 cron（`0 6 * * *`）自动推送两站
- [ ] 百度 token 填入后，baidu 引擎转为 `ok>0`

### 用户侧待办

- [ ] 百度站长平台取「快速收录」token → 填服务器 `.env.production` 的 `BAIDU_PUSH_TOKEN=` → `docker restart admin-prod`
- [ ] Google GSC 添加 www + zandian 两资源并验证 → 各自提交 sitemap
- [ ] Cloudflare WAF 加 Skip 规则放行 zandian 站的 `/sitemap.xml`、`/robots.txt`、IndexNow key 文件、百度验证文件
- [ ] 服务器 `.env.production` 补 `PUBLIC_BASE_URL_SECONDARY=https://zandian.fight4beauty.com`

## 11. 关键实现说明

### 11.1 为什么 canonical 必须在响应期按 Host 区分

两站共用同一份构建产物（CF Pages 与 Vercel 部署同一 `dist`），构建期硬编码只能服务一个域名。
vite 5 的 `transformIndexHtml` 的 `ctx` 只有 `path/filename/server/bundle/chunk/originalUrl`，
**拿不到请求 Host 头**，故 dev 走 `configureServer` 中间件在 HTML 响应前改写；
build 产物是静态文件，靠部署方对 HTML 设 `Cache-Control: no-store`（`vercel.json` 与 `public/_headers` 已有）保证边缘不缓存。

**生产静态产物的改写由两套机制分别承担**：

| 部署通道 | 机制 | 位置 |
|---|---|---|
| Vercel（www） | 构建期 `transformIndexHtml` 无法拿 Host → 但 www 只有一个域名，产物硬编码 www 即正确 | 无需额外处理 |
| Cloudflare Pages（zandian） | **Pages Function 边缘中间件按 Host 改写 HTML** | 仓库根 `functions/_middleware.js` |

⚠️ CF Pages 的 `/functions` 必须在**仓库根**（不能在静态产物目录 `dist` 里），Git 集成按约定自动识别，无需额外配置。
`functions/_middleware.js` 的 `RULES` 与 `vite-plugin-seo-host.ts` 的 `RULES` **必须保持一致**，改一处须两处同步。

### 11.2 为什么 sitemap 快照按站点分两份

`d502bc9df`（同日未部署）把 sitemap 改为读 `cron_config` 单份快照 `sitemap_snapshot`。
单份快照的 `<loc>` 只能用一个域名，无法同时服务两站，故改为 `sitemap_snapshot:<host>` 两份，
`refreshSitemapSnapshot()` 遍历站点列表分别写入（库数据只查一遍，两站共享同一批行）。

### 11.3 为什么从默认引擎移除 `google_sitemap`

Google 的 sitemap ping 端点（`google.com/ping`）官方已于 2023 年废弃，该引擎恒 `ok=0 fail=1`，
在日志里只制造噪音且让「全引擎失败」判定更容易误触发。Google 覆盖改走 GSC 人工提交 sitemap。
引擎函数保留，工作流节点仍可手动选它（便于验证连通性）。

### 11.4 生产变更与回滚

- `workflow_definition #23`：备份 `.temp/seo-audit/workflow-23-backup.json`，回滚即把 `nodes` 写回原值
- 服务器 `.env.production`：改动前先 `cp` 备份
- 前端/后端代码：标准 git revert
