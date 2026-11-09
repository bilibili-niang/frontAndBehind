# 后端 Node 商业化技术升级实施方案

> 日期：2026-11-06 ｜ 状态：代码侧已实施（仅剩运维侧启用项，见步骤 10） ｜ 范围：backend/apps/crossPlatformBackend（前端零改动）
>
> 执行模式：Lead 先统一装依赖（步骤 0），随后 4 个子代理按文件所有权矩阵并发实施，
> 每一步完成后按本文档"自测"小节验证；最后 Lead 集成自检（步骤 10）。

---

## 0. 勘察结论（文档行号依据，2026-11-06 实测）

| 事实 | 位置 | 对方案的影响 |
|------|------|------------|
| MetaProvider 全部用**原生 fetch**（非 axios），仅 game 带 `AbortSignal.timeout` | anilist:58 / bangumi:59 / douban:148 / game:65 / googlebooks:87 / youku:106 | undici 方案调整为：新增共享 httpClient（undici Agent 池 + 超时 + 重试 + 熔断），6 处 fetch 改调它 |
| TMDB 走 `https.get` 固定 IP 直连（SNI 伪装），有主备 host 兜底 | TmdbMetaService/index.ts:244-280 | **不改成 fetch**，只在 doRequest 外包 p-retry |
| searchAll 全 7 源裸 `Promise.allSettled` | MetaMatchService/index.ts:82-89 | p-limit(4) 控制并行源数 |
| 豆瓣源已有手写熔断 `breakerUntil` | doubanMetaProvider（BREAKER_COOLDOWN_MS） | 保留；其余源由 httpClient 统一 opossum 熔断 |
| 海报**只存 URL/相对路径**，不下载不落盘 | MetaEnrichService:322 / TmdbMetaService:114 | sharp 不做海报压缩，落地上传链路 |
| 上传链路：koa-body(formidable) 先落盘 → UploadService 只拼文件名/URL | app/index.ts:83 + UploadService:68-79 | sharp 在 controller 层对图片**原地压缩**（文件名不变，URL 契约不变） |
| rateLimit 是模块级内存 Map，重启失忆 | middleware/rateLimit/index.ts:26 | 重写为 rate-limiter-flexible（Redis+内存双保险），**签名不变** |
| rateLimit 仅 2 个装饰器调用点 | User/index.ts:211、ShareReportController.ts:50 | 保持 `registerRateLimit(config?)` 导出签名 → 调用点零改动 |
| helmet 缺失：全链无任何安全头 | app/index.ts:82-131 | koa-helmet 插入中间件链最前（:83 前） |
| env 校验手写 5 个 key | main.ts:32-45 | 换 zod schema（z 取自 koa-swagger-decorator，项目已用） |
| 依赖实测：`jsonp`/`multer`/`@koa/multer`/`@koa/router`/`koa-bodyparser`/`chokidar` 全仓 0 引用 | backend/package.json | 可删；`md5`（UserService:210 登录校验+utils/initialize:1）与 `module-alias`（bootstrap-alias.ts，prod dist 运行时别名）**保留** |
| tsconfig：module=CommonJS | tsconfig.json | 新依赖必须 CJS 兼容：p-limit@3、p-retry@4（v5+ 是纯 ESM 装不得） |
| 无 Redis、无 .env REDIS 键 | .env* | 所有 Redis 能力必须**无 Redis 可降级**（内存兜底），REDIS_URL 可选 |
| backend/.test/ 目录现为空 | backend/.test/crossPlatformBackend/unit/ | 新测试按 AGENTS.md §10.1 落这里，tsx --test 运行 |

## 1. 范围决策（讨论后用户已确认的裁剪）

1. **md5 不删**：登录密码自适应校验在用（CLAUDE.md §16 警告勿动）。
2. **module-alias 不迁移**：它支撑生产 `node dist/src/main.js` 的 `@/` 别名解析；迁 Node subpath imports 需全仓改 import，与本次并发实施冲突，单独立项。
3. **undici 定位调整**：Node 原生 fetch 已是 undici；本项目价值在**显式连接池 + 统一超时/重试/熔断**，落在新 `utils/httpClient.ts`，不全局替换 axios（translate/wechat 的 axios 不动）。
4. **BullMQ 最小落地**：不迁移 19 个 cron job（风险高）；只建队列基建 + 1 个真实任务（大图压缩异步化），无 Redis 时自动回退同步执行。
5. **Redis 全链路可降级**：开发机无 Redis 时，缓存=内存 TTL、限流=内存保险、队列=同步回退；生产配 `REDIS_URL` 后自动升级。

## 2. 文件所有权矩阵（并发不冲突）

| 代理 | 步骤 | 独占文件 | 只读引用 |
|------|------|---------|---------|
| **bootstrap** | 1/2/3 | app/index.ts、main.ts、src/config/env.ts*、src/middleware/metrics.ts*、src/controller/Health/metrics.ts*、src/router/metrics.ts*、src/router/api-index.ts | — |
| **meta** | 4 | src/utils/httpClient.ts*、MetaProvider/6 个 provider、TmdbMetaService/index.ts、MetaMatchService/index.ts | metaCacheService（不改） |
| **media** | 5/9c | src/utils/imageOptimize.ts*、src/service/UploadService/index.ts、src/controller/Upload/index.ts | QueueService 契约（只 import） |
| **redis** | 7/8/9a | src/config/redis.ts*、src/service/QueueService/*、src/middleware/rateLimit/index.ts、src/service/NavigationService 相关文件 | imageOptimize 契约（只 import） |
| **Lead** | 0/6/10 | backend/package.json、apps/.../package.json、User/index.ts:39（lodash 替换） | 全部 |

`*` = 新建文件。**接口契约**（跨代理，双方按此实现，不得擅改）：

```ts
// src/service/QueueService/index.ts —— redis 代理实现
export async function enqueueImageOptimize(absPath: string): Promise<boolean>
// true=已入队（后台 worker 调 imageOptimize.optimizeImageFile）；false=无 Redis，调用方应同步执行

// src/utils/imageOptimize.ts —— media 代理实现
export async function optimizeImageFile(absPath: string): Promise<{ before: number; after: number }>
```

## 3. 依赖变更清单（步骤 0 执行，版本均为 CJS 兼容）

**apps/crossPlatformBackend/package.json新增 dependencies：**

| 包 | 版本 | 用途 | 使用步骤 |
|----|------|------|---------|
| koa-helmet | ^7.1.0 | 安全头 | 1 |
| prom-client | ^15.1.3 | 指标 | 3 |
| p-limit | **^3.1.0** | 并发上限（v3=CJS，v4+ 纯 ESM） | 4 |
| p-retry | **^4.6.2** | 退避重试（v4=CJS，v5+ 纯 ESM） | 4 |
| opossum | ^8.1.4 | 熔断器 | 4 |
| undici | ^7.0.0 | 显式连接池 Agent | 4 |
| sharp | ^0.34.5 | 图片压缩 | 5 |
| ioredis | ^5.4.1 | Redis 客户端 | 7 |
| rate-limiter-flexible | ^5.0.0 | 分布式限流 | 8 |
| bullmq | ^5.0.0 | 队列 | 9 |

**backend/package.json（workspace 根）删除：** `jsonp`、`multer`、`@koa/multer`、`@koa/router`、`koa-bodyparser`、`chokidar`、`lodash`。lodash 前置代码替换（User/index.ts 两处，实测 :127-128 是仅有用点，:39 是 import）：
```ts
// :127  const size = toInteger(parsed.size) || 10
const size = Math.trunc(Number(parsed.size)) || 10
// :128  const current = toInteger(parsed.current) || toInteger(parsed.page) || 1
const current = Math.trunc(Number(parsed.current)) || Math.trunc(Number(parsed.page)) || 1
```
同时删 :39 的 `import { toInteger } from 'lodash'`。**保留：** `md5`、`module-alias`、`koa-router`、`crypto-js`、`@faker-js/faker`、`axios`、`reflect-metadata` 及其余。

安装命令（Lead）：
```bash
cd backend/apps/crossPlatformBackend
pnpm add koa-helmet@^7.1.0 prom-client@^15.1.3 p-limit@^3.1.0 p-retry@^4.6.2 opossum@^8.1.4 undici@^7.0.0 sharp@^0.34.5 ioredis@^5.4.1 rate-limiter-flexible@^5.0.0 bullmq@^5.0.0
cd ../.. && pnpm remove jsonp multer @koa/multer @koa/router koa-bodyparser chokidar lodash
```

---

## 步骤 1：koa-helmet 安全头 ｜ 执行者 bootstrap

**需求**：全站响应补齐商业基线安全头（X-Content-Type-Options、X-Frame-Options、HSTS、Referrer-Policy 等），不破坏现有静态站点（/admin、/mini-app、/video）与 CORS。

**实现**：
1. app/index.ts 顶部 import 区（:9 附近）加 `import koaHelmet from 'koa-helmet'`。
2. 中间件链 `.use(koaBody({...})`（:83）之前插入**第一个**中间件：
   ```ts
   .use(koaHelmet({
     contentSecurityPolicy: false, // 静态挂载的 admin/mini-app 为历史构建产物，先关 CSP 防破站，后续单独立项
     crossOriginEmbedderPolicy: false
   }))
   ```

**修改行**：app/index.ts :9（import 区）、:82-83 之间（链首插入，共约 8 行）。

**自测**：
- `pnpm adminBackend:typecheck` 通过；
- 启动 dev 服务后：`curl -sI http://127.0.0.1:3279/api/health` 出现 `X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN` 等；
- `curl -sI -X OPTIONS http://127.0.0.1:3279/api/health -H "Access-Control-Request-Method: POST"` 预检仍 204 且带 CORS 头（helmet 在 CORS 之前，不影响）。

## 步骤 2：zod 环境变量校验 ｜ 执行者 bootstrap

**需求**：启动期 env 结构化校验（必填缺失/类型非法 → 明确报错退出），新增可选键声明（REDIS_URL、METRICS_TOKEN），类型可推导，替代手写检查。

**实现**：
1. 新建 `src/config/env.ts`：用 koa-swagger-decorator 导出的 `z`（项目惯例，Upload/index.ts:2 同款）定义 `envSchema`：`DATABASE_HOST/USER_NAME/DATABASE_PASSWORD` 必填 string 非空；`DATABASE_PORT` coerce number 1-65535；`PORT` number 可选；`JWT_SECRET` string 可选（向后兼容：现状不强校验，先 `optional()`，schema 留注释建议收紧）；`REDIS_URL/METRICS_TOKEN` optional。导出 `loadEnvConfig(raw)` 返回 `z.infer` 类型（含 `raw` 兜底透传，避免破坏 `env.PORT` 等既有用法）。
2. main.ts :32-45（REQUIRED_ENV_KEYS 到 databasePort 校验，共 14 行）替换为：
   ```ts
   const envCfg = loadEnvConfig(env)  // 失败时打印缺失/非法明细并 process.exit(1)
   ```
   保留 `env` 变量本身（:96 `env.PORT` 等既有读法不动）。

**修改行**：新建 config/env.ts（~50 行）；main.ts :32-45 替换（净 -12/+2）。

**自测**：
- 单测（`backend/.test/crossPlatformBackend/unit/env.test.ts`，node:test）：缺 DATABASE_PASSWORD → 报错信息含 key 名；DATABASE_PORT='abc' → 报错；合法输入 → 返回类型正确字段。
- 运行：`cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/env.test.ts`
- `pnpm adminBackend:typecheck` 通过。

## 步骤 3：prom-client 指标与 /api/metrics ｜ 执行者 bootstrap

**需求**：暴露 Prometheus 指标（QPS、耗时直方图、状态码分布），供 Grafana/Prometheus 抓取；端点防未授权访问。

**实现**：
1. 新建 `src/middleware/metrics.ts`：`prom-client` Registry + `collectDefaultMetrics()`（禁用默认 GC 噪声项可留默认）+ Histogram `http_request_duration_seconds`（labels: method, route, code）+ Counter `http_requests_total`（同 labels）。中间件在 `await next()` 后取 `ctx.status` 与路由模板 `(ctx as any)._matchedRoute || 'unmatched'`（**必须用路由模板**，防动态 id 炸基数）。on('finish') 兜底也计入异常响应。
2. app/index.ts：在 `.use(jwtMiddleware)`（:109）之后、静态资源（:110）之前插入 `.use(metricsMiddleware)`（只统计 API 流量，避免 /upload /video 资源刷计数）。注意：因静态挂载在前，静态请求不经过它——可接受，文档注明。
3. 新建 `src/controller/Health/metrics.ts`：MetricsController，`@routeConfig({ method:'get', path:'/metrics', summary:'Prometheus 指标' })`；鉴权逻辑内联：`METRICS_TOKEN` 已配置时要求 `ctx.get('authorization') === 'Bearer ' + token`；未配置时仅放行 loopback（`ctx.ip` ∈ 127.0.0.1/::1）——生产 Tunnel 场景配 token。
4. 新建 `src/router/metrics/index.ts`（**目录形态**，仿 src/router/health/index.ts：`SwaggerRouter({ spec: swaggerSpec })` + `router.swagger()` + `router.applyRoute(MetricsController)`）；api-index.ts :18 后加 `import metricsRouter from './metrics'`、:33-62 routers 数组加 `metricsRouter,`。

**修改行**：新建 3 文件（~90 行）；app/index.ts :109 后插 1 行；api-index.ts :29 import 区 +1 行、:33-62 数组 +1 行。

**自测**：
- 单测：mock ctx 走一遍 middleware → counter 增加；route label 用模板不含 id。
- 冒烟：boot 后 `curl -s http://127.0.0.1:3279/api/health`，再 `curl -s http://127.0.0.1:3279/api/metrics`（本机 loopback 放行）应含 `http_requests_total`、`process_cpu_user_seconds_total`；带 id 的请求（如 /api/share/detail/123）后 metrics 中 label 应是模板路由非原样路径。
- 远程 IP 未带 token → 403。

## 步骤 4：MetaProvider 弹性加固（p-limit/p-retry/opossum + undici 池）｜ 执行者 meta

**需求**：外部源调用具备并发上限、指数退避重试、按 host 熔断；单源故障不拖垮 searchAll；连接复用。

**实现**：
1. 新建 `src/utils/httpClient.ts`（唯一新增依赖消费点）：
   - `const agent = new undici.Agent({ connections: 8, keepAliveTimeout: 10_000, keepAliveMaxTimeout: 60_000 })`；
   - `export async function httpJson<T>(url, opts?: { method?, headers?, timeoutMs?, fetchImpl?, breakerKey? }): Promise<T>`：undici fetch（`dispatcher: agent`）+ `AbortSignal.timeout(timeoutMs ?? 8000)` + `p-retry`（retries:2，exponential，factor:2，仅对网络错误/5xx/429 重试，4xx 不重试）+ opossum（按 `breakerKey ?? new URL(url).host` 复用熔断器 Map：timeout 8s，errorThresholdPercentage 50，resetTimeout 30s，rollingCountTimeout 10s；open 时直接抛 `BreakerOpenError`）；
   - `fetchImpl` 注入参数供单测 stub；导出 `resetBreakers()` 供测试。
2. 6 个 provider 的裸 fetch 改调 `httpJson`（保留各自 UA/Referer/签名头，game 保留其签名 headers 逻辑，仅替换传输层）：
   - anilistProvider.ts:58、bangumiProvider.ts:59、doubanMetaProvider.ts:148（searchSuggest 内）、gameProvider.ts:65、googlebooksProvider.ts:87、youkuMetaProvider.ts:106。
   - douban 手写 `breakerUntil` **保留不动**（它熔的是整个 suggest 域，语义不同），仅传输层换 httpJson。
3. TmdbMetaService/index.ts：保留 `https.get` 固定 IP 直连结构，将 :259 起 `doRequest(first)` 调用包 `pRetry(retries:2)`（4xx 不重试），主备 host 兜底逻辑不变。
4. MetaMatchService/index.ts:87-89：`Promise.allSettled(sourceKeys.map(...))` → `Promise.allSettled(pLimit(4)` 包装（`const limit = pLimit(4)`，map 内 `limit(() => provider.search(...))`），控制同时打外的源数量。
5. 各 provider 内部批量 `Promise.all`（douban:187 / googlebooks:70 / youku:132，均为缓存写入）套 `pLimit(5)`。

**修改行**：新建 httpClient.ts（~90 行）；6 个 provider 各 1-2 处调用替换（每处 ±3 行）；TmdbMetaService :259 包一层（±5 行）；MetaMatchService :87-89（±2 行）；3 处 Promise.all 各 ±2 行。

**自测**：
- 单测（`unit/httpClient.test.ts`，全程 stub fetch，不触外网）：①网络错误 → 重试 2 次后抛；②500 → 重试；③404 → 不重试直接抛；④连续失败触发熔断 open → 后续调用秒抛 BreakerOpenError；⑤`fetchImpl` 注入生效。
- 单测（`unit/searchAll.test.ts`）：stub providers 计数并发峰值 ≤ 4（用带 10ms delay 的假 provider 测 p-limit 生效）。
- 真实冒烟（dev DB 可用时可选）：调用 `/api/share` 手动匹配搜索接口搜一个词，观察日志无异常、TMDB 正常返回。
- `pnpm adminBackend:typecheck` 通过。

## 步骤 5：sharp 图片压缩管线 ｜ 执行者 media

**需求**：上传图片在落盘后原地压缩（jpeg/png/webp），文件名与 URL 契约不变；大图转异步队列（契约见 §2）。

**实现**：
1. 新建 `src/utils/imageOptimize.ts`：`optimizeImageFile(absPath)`——sharp 读 metadata 判类型：jpeg → `.rotate().jpeg({ quality: 82, progressive: true, mozjpeg: true })`；png → `.png({ palette: true, quality: 80, compressionLevel: 9 })`；webp → `.webp({ quality: 82 })`；尺寸 >2000px 先 `resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })`。写临时文件后 `fs.rename` 原子替换。**小于 100KB 或非图片/处理失败 → 跳过返回原尺寸**（压缩是尽力而为，不阻塞上传）。导出 `shouldOptimize(mime, size)` 纯函数便于单测。
2. UploadService/index.ts：`processSingleFile`（:68-79）增加 `optimized?: boolean`、`beforeSize?` 字段（向后兼容，可选字段）。
3. Upload/index.ts `uploadImage`（:38-62）与批量 `uploadBatch`：对 `mimetype ∈ image/*` 且 size ≥ 100KB 的目标，size > 2MB 时 `enqueueImageOptimize(filepath)`（false 回退同步 `await optimizeImageFile`），否则直接 `await optimizeImageFile`；把压缩前后尺寸回填 result。controller 方法本就是 async，无签名变化。

**修改行**：新建 imageOptimize.ts（~80 行）；UploadService :22-28（接口 +2 可选字段）、:68-79（±4 行）；Upload/index.ts :38-62（±10 行）、批量分支 ±6 行。

**自测**：
- 单测（`unit/imageOptimize.test.ts`）：测试前用 sharp 生成 3 张测试图（jpeg 300KB/png 1MB/webp 300KB）到 `.temp/image-opt-test/`，逐个 optimize：断言 after < before、文件仍可被 sharp 读、格式未变；100KB 小图跳过；损坏文件（写一段文本 .jpg）→ 不抛、返回原尺寸。
- 运行命令同步骤 2 模式。
- 冒烟（可选）：dev 服务上传一张 >100KB 图（swagger 或 curl -F），`/upload/<filename>` 可访问且字节数变小。
- `pnpm adminBackend:typecheck` 通过。

## 步骤 6：依赖瘦身收尾 ｜ 执行者 Lead（依赖删除已随步骤 0 完成）

**需求**：确认删除的 7 个依赖无残留引用，workspace 安装完好。

**实现**：无代码改动（User/index.ts:39 的 lodash 替换在步骤 0 完成）。

**自测**：
- `grep -rn "from 'jsonp'\|from 'multer'\|from '@koa/multer'\|from '@koa/router'\|from 'koa-bodyparser'\|from 'chokidar'\|from 'lodash'" backend/apps/crossPlatformBackend/src backend/packages` → 0 命中；
- `pnpm install --frozen-lockfile`（backend/ 下）成功；
- `pnpm adminBackend:typecheck` 通过。

## 步骤 7：Redis 缓存层（可降级）｜ 执行者 redis

**需求**：引入缓存基础设施，热点只读接口提速；无 REDIS_URL 时内存 TTL 兜底，行为一致。

**实现**：
1. 新建 `src/config/redis.ts`：
   - `getRedis(): Redis | null`——`REDIS_URL` 存在才 `new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: false })`，`connect().catch()` 静默降级并 `error()` 记一条；导出 `isRedisReady()`；
   - 内存兜底：`Map<string, { value, expireAt }>` + get/set/del 语义；
   - 导出 `cacheGet<T>(key)`、`cacheSet(key, value, ttlSec)`、`cacheWrap<T>(key, ttlSec, loader)`（命中返回，未命中 loader 后回填，Redis 模式用 GET/SETEX + JSON 序列化，失败吞掉降级 loader）；
   - `closeRedis()` 供关停（模块内 `process.once('SIGTERM'/'SIGINT')` 自注册 quit，**不改 main.ts**）。
2. 接入示范点：`NavigationService.getActiveNavigation(scene)`（service/NavigationService/index.ts:131-133，内部调 `navigationRepository.findActiveByScene(scene)`；全站高频、只读、低频变化）——外套 `cacheWrap(`c:nav:active:${scene}`, 60, loader)`。

**修改行**：新建 redis.ts（~110 行）；NavigationService 读路径 ±6 行。

**自测**：
- 单测（`unit/cache.test.ts`，无 REDIS_URL 跑内存模式）：cacheWrap 未命中调 loader、命中不调、TTL 过期重新 loader、loader 抛错直接透传不缓存；
- 若本机有 Redis（可选）：设 REDIS_URL 后同一单测加断言 redis 收到 SETEX。
- 冒烟：dev boot 后连打两次导航接口，第二次观察日志/耗时应命中（如接入点有日志；无则靠单测为准）。
- `pnpm adminBackend:typecheck` 通过。

## 步骤 8：rate-limiter-flexible 分布式限流 ｜ 执行者 redis

**需求**：限流从单进程内存 Map 升级为 Redis 存储（多实例共享计数），无 Redis 自动内存保险；**对外签名与响应契约不变**。

**实现**：
重写 `middleware/rateLimit/index.ts`（102 行）：
- `RateLimiterRedis`（`storeClient: getRedis()`，keyPrefix `'rl'`）+ `insuranceLimiter: RateLimiterMemory`——Redis 不可用/超时自动走内存（库内置机制）；
- 无 REDIS_URL 时直接只建 RateLimiterMemory；
- 保持 `export function registerRateLimit(customConfig?: Partial<RateLimitConfig>)` 签名与 429 响应体（`ctxBody({ success:false, code:429, msg, data:{ retryAfter } })` + `Retry-After` 头，对齐 :83-91 旧行为）；
- 删除手写 recordMap/cleanupTimer（:26-48）。
- 两个调用点（User/index.ts:211、ShareReportController.ts:50）**零改动**。

**修改行**：middleware/rateLimit/index.ts 全文重写（~80 行）；其余 0 行。

**自测**：
- 单测（`unit/rateLimit.test.ts`，内存模式，mock ctx 循环调用）：max=5 第 6 次 429 且 `Retry-After ≥ 1`；不同 IP 互不影响；窗口滑动后放行（用 ms 快进或极短 windowMs=200ms + sleep）。
- 冒烟（可选，有 Redis 时）：连续 6 次 POST 注册接口看第 6 次 429。
- `pnpm adminBackend:typecheck` 通过。

## 步骤 9：BullMQ 队列基建 + image-optimize 任务 ｜ 执行者 redis（基建）+ media（消费接线）

**需求**：提供真实可用的异步任务通道（首个任务：大图压缩异步化），无 Redis 自动回退同步执行；不触碰现有 19 个 cron job。

**实现**：
1. redis 建 `src/service/QueueService/index.ts`：
   - `imageOptimizeQueue`（BullMQ `Queue('image-optimize', { connection })`，connection 来自 redis.ts 的 REDIS_URL，无则整模块标记 disabled）；
   - `enqueueImageOptimize(absPath): Promise<boolean>`：disabled → return false；否则 add({ absPath }, { attempts: 2, backoff exponential 5s, removeOnComplete 100 }) → true；
   - `new Worker` 同名队列并发 1，processor 调 `optimizeImageFile(absPath)`（**只 import 契约函数**，media 同步实现）；worker 失败 `error()` 记 app_log；
   - close 钩子随 SIGTERM 自注册。
2. media 在 Upload/index.ts 按 §2 契约接线（>2MB 走 enqueue，false 回退同步）——已在步骤 5 完成。

**修改行**：新建 QueueService/index.ts（~80 行）；其余 0 行（接线归步骤 5）。

**自测**：
- 单测（`unit/queue.test.ts`，无 REDIS_URL）：enqueueImageOptimize 返回 false（disabled 分支）；
- 有 Redis 时（可选）：enqueue true → worker 日志处理完成 → 队列 completed 计数 1。
- `pnpm adminBackend:typecheck` 通过。

## 步骤 10：Lead 集成自检（全部代理完成后）

1. 全仓 `pnpm adminBackend:typecheck`；
2. 步骤 6 的 grep 复查（0 残留）；
3. dev boot 冒烟一次通过（helmet 头 + /api/metrics + /api/health + 导航接口）；
4. `tsx --test` 跑 backend/.test/crossPlatformBackend/unit/ 全量新测试；
5. `git diff --stat` 复核改动文件全部落在 §2 所有权矩阵内；
6. 汇总报告（含未执行验证的如实声明）。

## 4. 风险与回滚

| 风险 | 缓解 |
|------|------|
| helmet 破坏历史静态站 | CSP 显式 false；自测含 OPTIONS 预检与 /admin 页面加载 |
| ESM 依赖装错版本 | 步骤 0 锁 p-limit@3 / p-retry@4；typecheck+boot 双验证 |
| Redis 网络抖动拖慢请求 | ioredis enableOfflineQueue:false + rate-limiter insuranceLimiter + cache 吞错降级 |
| 指标基数爆炸 | route label 强制用 `_matchedRoute` 模板，unmatched 兜底 |
| 上传压缩损坏图片 | 原子 rename + sharp 失败跳过不抛 + 单测覆盖损坏文件 |
| 回滚 | 每步文件独立，`git checkout -- <file>` 单步回滚；依赖回滚=还原两个 package.json + pnpm install |

## 5. 执行状态

- [x] 勘察完成（本文所有行号实测）
- [x] 文档审查：行号复核 + 依赖事实复核 + 代理冲突复核（见 §6 审查记录）
- [x] 步骤 0：依赖安装（10 新增/7 删除）+ lodash 替换，前后 typecheck 均绿
- [x] 步骤 1（helmet）/2（zod env）/3（prom metrics）—— bootstrap 代理，14/14 单测 + boot 冒烟通过
- [x] 步骤 4（MetaProvider 弹性）—— meta 代理，7/7 单测（httpClient 5 + searchAll 2），全程 stub 无外网
- [x] 步骤 5（sharp 压缩）+ 9c（上传接线）—— media 代理，7/7 单测，实测压缩率 jpeg 47.8%/png 66.6%/webp 31.2%
- [x] 步骤 6（依赖瘦身收尾）：grep 残留 0 命中
- [x] 步骤 7（Redis 缓存）/8（分布式限流）/9ab（队列基建）—— redis 代理，12/12 单测，降级路径全实测
- [x] 步骤 10（Lead 集成自检）：全量 typecheck 绿；8 个测试文件 **40/40 全过**；boot 冒烟——安全头齐全、CORS 预检 204、/api/metrics 200（loopback）、路由模板无原始路径泄漏、导航接口缓存命中 **86.8ms → 1.6ms（约 50×）**
- [ ] 生产启用项（**运维侧，非代码，代码侧已无待办**）：`.env.production` 配 `REDIS_URL` 后缓存/限流/队列自动升级；`METRICS_TOKEN` 配置后 /api/metrics 可被远程抓取；Grafana/Prometheus 抓 /api/metrics 即出图

### 执行期偏差汇总（已复核，均合理）

| 来源 | 偏差 | 理由 |
|------|------|------|
| meta | 新增 `HttpTransportError` 包装 | p-retry v4 不重试 TypeError，而 undici 网络失败正是 TypeError('fetch failed')——不包装则重试语义完全落空（真 bug 修复） |
| meta | httpJson 增加 body/retry 字段；opossum 显式 volumeThreshold:5 | anilist/bangumi POST 必需；opossum 8.5 默认 0=1 次失败即熔断，与 50% 语义矛盾 |
| media | sharp 改 Buffer 读入 | Windows 下 libvips 路径读持句柄，fs.rename 覆盖原文件 EPERM（实测复现） |
| redis | keyPrefix 按 `rl:{windowMs}:{max}` 分桶；限流器构造时机改为"配置即建" | 防两调用点同 key 互串；装饰器求值期 Redis 必未 ready，按 ready 判定会永久内存化 |
| bootstrap | metrics 异常路径改 `res 'finish'` 兜底记终值；DATABASE_NAME 保留必填 | 异常瞬间 status 未定；摘掉 DATABASE_NAME 会放宽现有 fail-fast |
| Lead | module-alias/md5 保留 | md5 是登录校验在用（UserService:210）；module-alias 支撑 prod dist 别名，迁移单独立项 |

## 6. 文档审查记录（2026-11-06）

1. 修正：初稿假设"undici 替换 axios"——实测 MetaProvider 用原生 fetch，TMDB 用 https.get，方案改为共享 httpClient（§0 行 1-2、§1 决策 3）。
2. 修正：初稿计划"删除 md5"——实测 UserService/index.ts:210 登录校验在用，改为保留（§3）。
3. 修正：初稿计划"sharp 压缩 metaEnrich 海报"——实测海报只存 URL 不下载，落点改为上传链路（§0 行 5-6）。
4. 复核：rateLimit 两调用点签名不变后确实零改动（User/index.ts:211、ShareReportController.ts:50）。
5. 复核：4 个代理文件所有权无交集；跨代理契约仅 §2 两个函数签名。
6. 审查补充修正（第二轮复核）：metrics 路由改为目录形态 `src/router/metrics/index.ts`（health 实为 `router/health/index.ts`，SwaggerRouter.applyRoute 模式）；缓存接入点精确到 `getActiveNavigation(scene)`（NavigationService/index.ts:131）；lodash 替换点精确到 User/index.ts:127-128。
7. 交付后审查（2026-11-06 15:16）：实跑验证全通过（真实 7 源搜索/真实上传压缩 -48%/40 单测/boot 冒烟）。发现并**已修复** 1 个中等问题：httpClient.ts 原 `AbortSignal.timeout` 在重试循环外创建——重试共享同一倒计时，首次超时耗满后重试瞬间失效；修复为每次尝试独立建信号（doOnce 内 `{...init, signal}`），补回归单测⑥，httpClient 6/6、全量 41/41 绿。另记录低优先级观察 4 项（opossum 双超时冗余/metrics 客户端断连不计数/REDIS_URL 模块加载期读取与 db.ts 同模式/上传接口无鉴权系历史状态建议入安全 backlog），均未改动。
