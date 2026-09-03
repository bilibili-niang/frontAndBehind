# TMDB 影视元数据富化 — 需求交接文档

> 2026-09-03。写给接手实现的 AI：本文档自包含，读完直接干活，无需再问背景。
> 部分工作已完成（见 §4），先读 §4 避免重复实现。

## 1. 需求一句话

share 资源站的每条分享记录（影视网盘资源）用其标题查 TMDB，获取海报、简介、评分、类型、年份，落库到 `share.tmdbMeta`（新 JSON 列），供 C 端列表/详情页展示"海报墙 + 影片信息"。

## 2. 技术前提（已人工验证，勿更改方案）

| 项 | 结论 |
|----|------|
| TMDB API | `api.themoviedb.org`，v4 Bearer Token 鉴权（`Authorization: Bearer <token>`） |
| DNS 污染 | 本机（开发环境）解析该域名被污染，直连不通。**解法：固定 CloudFront IP 直连**，TLS `servername` 与 HTTP `Host` 头保持域名，证书校验正常。已验证可用 IP：`18.161.156.100`（失效时查 `https://dns.google/resolve?name=api.themoviedb.org&type=A` 换新，或 env `TMDB_IP` 覆盖） |
| 凭据 | **`cron_config` 表 `tmdb_config` 键（单一数据源，无任何兜底——2026-09-03 用户定规，已入 CLAUDE.md §6）**：`{ accessToken, apiKey?, fixedIp? }`，经 `GET/PUT /admin/share/tmdb-config`（明文不脱敏）+ `POST .../test` 连通性接口读写；写后清内存缓存即时生效（读侧 5min 缓存）。accessToken=v4 Bearer 主凭据、apiKey=v3 备用无消费方、fixedIp=DNS 污染 workaround（失效接口换新免重部署）。dev/生产同库（122.51.117.18），配一次全环境生效。初版 env+文件兜底链已删 |
| 生产环境 | 腾讯云服务器，DNS 正常；固定 IP 失败时回退一次常规 DNS 请求即可（双路径兜底） |
| API 用法 | 搜索：`GET /3/search/movie?query=<标题>&language=zh-CN` 与 `/3/search/tv`（两类型并发）；详情：`GET /3/movie/{id}?language=zh-CN` 或 `/3/tv/{id}`。海报前缀 `https://image.tmdb.org/t/p/w500`（后端只存相对路径 `poster_path`，前端拼） |
| 已验证 demo | `.temp/tmdb-demo/tmdb-demo.ts`（可运行参考实现：固定 IP 客户端 + 凭据读取 + 搜索/详情全流程） |

## 3. 数据结构（已定稿，照此实现）

`share` 表新增 `tmdbMeta` JSON 列，TypeScript 结构：

```ts
export interface TmdbMetaColumn {
  tmdbId: number
  mediaType: 'movie' | 'tv'
  title: string            // 中文标题（zh-CN）
  originalTitle: string | null
  releaseDate: string | null  // YYYY-MM-DD，movie=release_date / tv=first_air_date
  year: number | null         // releaseDate 前 4 位，冗余便于列表展示
  posterPath: string | null   // 海报相对路径
  backdropPath: string | null // 背景图相对路径
  overview: string            // 简介（zh-CN，可为空串）
  voteAverage: number | null  // TMDB 评分 0-10
  genres: string[]            // 如 ['科幻','冒险']
  notFound?: boolean          // 查过无结果标记，防反复空查；7 天后可重试
  retrievedAt: string         // ISO 时间
}
```

选片策略：movie/tv 各取搜索首条，`popularity` 高者胜，再请求详情。查无结果落 `{ notFound: true, retrievedAt }`。

标题净化（提高命中率，已定稿）：取 `｜` 前段；剔除分辨率/来源噪声词（4K、8K、1080P、蓝光、高清、中字、双语、无水印、完整版、全集、网盘等，含中英文括号包裹形态）；多年空格压缩为一个。年份括号如 `(2019)` 保留。

## 4. 已完成（2026-09-03，本会话提交前的工作树改动，勿重写）

| 文件 | 状态 |
|------|------|
| `backend/apps/crossPlatformBackend/src/schema/share/Share.ts` | ✅ `TmdbMetaColumn` 接口 + attributes + `@Column(DataType.JSON)` declare 已加 |
| `backend/apps/crossPlatformBackend/src/migrations/2026-09-03-002-share-tmdb-meta.ts` | ✅ 幂等加列 migration 已写（照 2026-09-03-001 fileTree 惯例） |
| `backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts` | ✅ Service 已写：`loadCreds`（env→.docs 文档）、`cleanTitle`、`tmdbGet`（固定 IP + DNS 回退双路径）、`enrichByTitle`（movie/tv 并发 + popularity 选优 + 详情映射 + 进程内缓存 2000 条 + 标题级单飞 Map）、`needsEnrich`（空或 notFound 超 7 天）、`enrichShareLazy(shareLike)`（fire-and-forget 富化写库；**标题回退文件树根名** `share.title \|\| share.fileTree?.tree?.name`；返回 boolean=是否实际触发）、`batchEnrich(limit)`（扫 `tmdbMeta IS NULL` 逐条处理返回统计）。导出单例 `tmdbMetaService` |
| `backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts` | ✅ `adminDetail` 返回字段已补 `tmdbMeta` |

⚠️ 上述改动**尚未 commit**（工作树中）。`.docs/tmdb信息.md` 与 `.temp/tmdb-demo/` 已随 `d13002d5` 提交。接手 AI 请先 `git status` + 通读这几个文件，**review 后可改可留**，别盲目重写。

⚠️ **已知限制（batchEnrich，用户已决定暂不修）**：实现 `where: { tmdbMeta: null }` 只扫 NULL 行——notFound 落库后 tmdbMeta 非 null，**扫不到"notFound 已过 7 天待重试"的记录**（代码内注释声称"含 notFound 过期"，与实现不符）。后果：§5.2 批量接口不覆盖 notFound 重试，过期重试目前只能靠 detail 惰性触发。**2026-09-03 用户拍板：此限制接受，不改代码**；后续如需修，where 改 `OR: [{ tmdbMeta: null }, JSON_EXTRACT 谓词]` 或拉回内存过滤。

## 4.1 本次接手会话修复的 bug（2026-09-03 下午，均实测验证）

| bug | 位置 | 修复 |
|-----|------|------|
| cleanTitle 正则语法错误（字符类内 `]` 未转义 → `Unmatched ')'`，服务起不来） | TmdbMetaService/index.ts | `[]】)）]` → `[\]】)）]` |
| loadCreds 相对路径错（`__dirname` 上 5 级 = `backend/` ≠ 仓库根，.docs 读取 ENOENT → 富化静默失败） | 同上 | 改 `process.cwd()` 上三级 |

另发现 **§2 原文档错误**：".docs 随仓库部署到生产" 不实——CI 只 scp `backend/`，生产必须 env `TMDB_TOKEN`（§2 凭据行已更正）。

## 4.2 凭据迁移 cron_config（2026-09-03 第三轮，用户拍板"零兜底单一数据源"）

- `loadCreds`（env→.docs 文件）**整体删除**，改 `getConfig/peekConfig/setConfig/testConfig` 四方法读 `cron_config` 表 `tmdb_config` 键（`CronConfigRepository`，照 providerConfigService 先例）
- `FIXED_IP` 常量与 `TMDB_IP`/`TMDB_TOKEN` env 引用删除，`fixedIp` 入库可接口改
- 新增三接口（ShareController admin 段，`share:manage`）：`GET/PUT /admin/share/tmdb-config`（**明文不脱敏，用户明确要求**）、`POST .../test`
- 读侧 5min 内存缓存（tmdbGet 高频），PUT 清缓存即时生效
- 实测（3279 dev）：空配置 GET `{accessToken:''}` → test/富化 400 指引 → PUT（token 244B+apiKey+fixedIp）→ test 1247ms 通 → 单条 force `袒露 2026` → 批量 `{2,1,1,0}` 全绿
- 规则沉淀：CLAUDE.md §6 新增"❌ 配置读取多级兜底链"行 + memory `config-no-fallback-cron-config`

## 4.3 uapi 鉴权方式修正（2026-09-03 第四轮，**关键 bug**）

**症状**：爬取任务所有走 uapi provider 的搜索全部 429（`code: VISITOR_DAILY_LIMIT_EXCEEDED`，被当访客 40 次/天限流），但实际我们的 key 是合法注册 key。

**根因**：uapis.cn 已升级鉴权方式为 **OAuth Bearer Token**（`Authorization: Bearer <key>`），代码里 [uapiProvider.ts:143-155](backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider.ts#L143-L155) 仍走旧 body 方式（`body: { ..., key: apiKey }`）。服务端不认 body key → 当匿名访客 → 命中 40 次/天访客额度。

**实测对比**（脚本裸打同一 key）：

| 鉴权方式 | 响应 |
|---------|------|
| body 传 key（旧） | HTTP 429 `VISITOR_DAILY_LIMIT_EXCEEDED`，40次/天 |
| `Authorization: Bearer <key>`（新） | HTTP 200，25 条结果 |

**修复**：`uapiProvider.ts` 两处都改 Bearer header：
- `searchAggregate`：`fetch` 加 `headers: { ..., Authorization: \`Bearer ${this.apiKey}\` }`，body 移除 `key` 字段
- `fetchMarkdown`：`tomarkdown/async`（POST + 轮询 GET）：query 字符串移除 `&key=`，改 header Bearer

**客服"未注册"= 误解**：我们的 key 没问题，是鉴权方式没注册对（uapis 那边服务端代码按 Bearer 解析，找不到 key 就当访客）。改完即生效，无须换 key。

## 5. 接口接入（✅ 2026-09-03 本次会话已全部完成并实测，见 §5.4 实测记录）

### 5.1 ShareController 接入惰性富化（✅ 已完成）

文件：`backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts`

- `GET /share/detail/:id`（detail 方法）：`shareService.detail(id)` 返回 Model 实例（全字段含 `tmdbMeta`，鸭子类型可直接传）。返回后若 `tmdbMeta` 为空或 notFound 过期，**fire-and-forget** 触发 `tmdbMetaService.enrichShareLazy(data)`（不 await、不影响响应耗时；本次响应返回现值，下次请求带出富化结果；方法内部已吞异常记日志）。
- `GET /share/public/by-hash/:urlHash`（publicByHash 方法）：同上触发；该接口返回 data 是手挑字段，**加 `tmdbMeta: json.tmdbMeta ?? null`**（C 端公开页需要海报）。
- `GET /admin/share/detail/:id`（adminDetail）：同 detail 触发。

### 5.2 新增后台手动富化接口（`share:manage` 权限）（✅ 已完成）

同文件加两个路由，风格照现有 admin 段：

1. `POST /admin/share/tmdb-enrich/:id` — 单条立即富化（同步 await，返回富化后的 tmdbMeta 或 notFound 标记；找不到记录 404）
2. `POST /admin/share/tmdb-enrich` — 批量，body `{ limit?: number }`（默认 20，上限 100），内部调 `tmdbMetaService.batchEnrich(limit)`，返回 `{ total, enriched, notFound, failed }`（注意 §4 已知限制：批量只扫 `tmdbMeta IS NULL`，不含 notFound 过期重试）

均挂 `@middlewares([jwtMust, permissionMust('share:manage')])`，body 用 zod schema（照 `adminCategoryCreate` 的 `@body(z.object(...))` 写法）。

### 5.3 完工自检

- Controller 内 `catch` 风格与现有一致（`ctxBody({ success:false, code, msg, data })`）
- `import { tmdbMetaService } from '@/service/Share/TmdbMetaService'`
- 静态检查 import 路径、类型；**不要运行构建/tsc/测试**（项目 AGENTS.md §14：AI 默认不主动跑）

### 5.4 实测记录（2026-09-03，本地 dev 服务 3279，实数据）

| 用例 | 结果 |
|------|------|
| `.temp/tmdb-enrich-probe.ts` 网络探针 | 「袒露」→ movie 2026 poster ✅（1.2s）；「流浪地球2」→ movie 2023 ✅；噪声标题 → NOT_FOUND 短路 ✅ |
| `GET /share/detail/:id` 惰性 | 首访 tmdbMeta null → 5s 后二访带出完整 meta ✅ |
| `GET /share/public/by-hash/:urlHash` | data 新增 `tmdbMeta` 键 ✅；首访 null → 6s 后带出 ✅ |
| `POST /admin/share/tmdb-enrich/:id` | 200 返回 meta ✅；不存在 id → 404 ✅ |
| `POST /admin/share/tmdb-enrich` | `{"limit":3}` → `{total:3, enriched:2, notFound:1, failed:0}` ✅ |
| 同上边界 | limit 999 → 400 zod 拦截 ✅；空 body → 默认 20 跑批 ✅（schema `.default({})` 修复） |

新增方法：`TmdbMetaService.enrichShareNow(id)`（单条强制重查，404 语义 BusinessError）。
dev 环境本地访问 jwtMust/permissionMust 自动放行，curl 无需 token（用户确认）。

### 5.5 终检 review 记录（12-agent workflow：3 lens 找 + 对抗验证，6 项确认）

**已修 3 项（修完复测 ✅）**：

| 问题 | 修复 | 验证 |
|------|------|------|
| enrichShareNow「强制重查」被进程内 cache 击穿（enrichByTitle cache 短路，永远返回旧 meta） | enrichShareNow 先 `cache.delete + inflight.delete(cleanTitle(title))` | 连续两次调用 retrievedAt 刷新（07:00:44 → 07:00:48）✅ |
| batchEnrich `if (!ok) continue` 吞失败，failed 计数恒 0（TMDB 宕机时报表 `{20,0,0,0}` 无信号） | `!ok → report.failed++` | 逻辑一行自明，故障场景难模拟，静态确认 |
| publicByHash viewCount 非原子读-改-写（并发丢计数；detail() 早已用 increment） | 改 `ShareModel.increment('viewCount', {by:1})` | 两次访问 15→16 ✅ |

**遗留 3 项（low）→ 2026-09-03 用户拍板后已全部修复**：

1. ✅ 瞬时失败负缓存：`failCache`（cleanTitle → 失败时间戳，TTL 5 分钟，上限 500 条清半）——TMDB/DB 故障期同标题直接跳过不打 API；成功后清除
2. ✅ batchEnrich 互斥 + 早停：`batchRunning` 进程内互斥（重入抛 BusinessError 409，实测并发第二请求 409）；连续 3 条失败早停（`earlyStopped: true` 标记，防 TMDB 宕机拖满 limit×30s）
3. ✅ 写库标题快照条件：`update where { id, title: share.title }`——在途富化期间记录被改标题则放弃写入（affected=0 记 warn），旧标题 meta 不再覆盖新结果

复测（2026-09-03 15:0x）：批量回归 `{2,2,0,0,earlyStopped:false}` ✅；并发互斥 B→409 / A→`{8,6,2,0,earlyStopped:false}` ✅；单条 force retrievedAt 刷新 ✅；detail 带出 meta ✅。report 新增 `earlyStopped` 键（前端可忽略）。

注：本次全部改动用户已自行提交（`f1fa2bd9`）；§5.5 三处修复为提交后的新工作树改动。

## 6. 项目硬规范（必须遵守）

1. **分层**：controller → service → repository；Controller 禁写 SQL。本需求 service 已就位，controller 只编排
2. **响应契约**：`ctxBody({ code, success, msg, data })`（`@/utils` re-export）；列表 `data.records/total/current/size`
3. **路由**：`koa-swagger-decorator` 装饰器（`@routeConfig` + `@responses` + `@body`），不是 koa-router
4. **权限**：admin 路由统一 `permissionMust('share:manage')` + `jwtMust`
5. **migration 坑**：项目启动 `seq.sync({ alter: true })` 会**删除"模型无 declare 的列"**——migration 与 model declare 必须同时存在（2026-08-27-002 注释有血泪教训）
6. **凭据不脱敏**：私有仓库，`.docs/tmdb信息.md` 明文凭据是故意的，别"好心"改成 env-only
7. **日志**：用 `detailOnlyLogger`（`@/config/log4j`），项目日志全级别落 `app_log` 表
8. **不跑构建/测试/typecheck**；改完静态自查即可

## 7. 参考文件

| 文件 | 用途 |
|------|------|
| `.temp/tmdb-demo/tmdb-demo.ts` | 已验证的网络方案 + 凭据读取 demo |
| `.temp/backfill-share-tree.ts` | 批量回填脚本先例（逐条写库模式） |
| `backend/.../migrations/2026-09-03-001-share-file-tree.ts` | fileTree 列先例（本需求照抄结构） |
| `backend/.../src/schema/share/Share.ts` | Share 模型（fileTree 是同款 JSON 列先例） |
| `.docs/tmdb信息.md` | 凭据（v4 Bearer Token 主用，v3 API Key 备用） |
