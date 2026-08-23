# Vercel Cron 配置说明

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 关联需求：[SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md)
> 关联参考：[SEO推送引擎API规格参考.md](./SEO推送引擎API规格参考.md)
> 关联实施：[SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md)
> 所属 Phase：P3（Vercel Cron + Function 框架先行，不依赖后端可用性）

---

## 1. 概述

P3 阶段目标：搭建 **Vercel Cron → Vercel Serverless Function → 后端 Koa** 的定时推送骨架。

### 1.1 本阶段范围

| 范围维度 | 内容 |
|---------|------|
| 工作区 | `frontApps/`（Vercel Function）+ `frontApps/vercel.json`（cron 配置） |
| 涉及文件 | 新增 `frontApps/api/cron/seo-push.ts`、修改 `frontApps/vercel.json` |
| 不做 | 后端 Koa 的 `/api/seo/cron-trigger`（Phase 2）、实际推送引擎实现（Phase 2）、飞书告警（Phase 5）、公开简历 SSG（Phase 4）、后台 SEO 推送页（Phase 5） |

### 1.2 设计原则

- **不依赖后端可用性**：本阶段 Function 框架先行，Function 与后端都按契约编写契约，后端实现后即可对接。
- **鉴权链双层**：Vercel Cron → Function 一层（CRON_SECRET），Function → 后端二层（X-Secret）。即使 Vercel Function URL 被泄露，攻击者也无法调用后端。
- **Cloudflare 兼容**：cron 响应 `Cache-Control: no-store`，sitemap `Cache-Control: no-store`，landing 页面 `Cache-Control: public, max-age=0, must-revalidate`（每次回源验证）。
- **可观测**：所有异常都打 console.error（Hobby 计划在 Vercel Dashboard → Functions → Logs 查看）。

### 1.3 触发链路

```
┌─────────────────────────────────────────────────────────────────┐
│ Vercel Cron                                                     │
│   schedule: 0 2 * * *  (UTC 02:00 = 北京时间 10:00)            │
│   GET /api/cron/seo-push?type=all                              │
│   Header: Authorization: Bearer <CRON_SECRET>  (自动注入)       │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Vercel Serverless Function                                      │
│   path: frontApps/api/cron/seo-push.ts                          │
│   runtime: nodejs18.x                                           │
│                                                                 │
│   ① 校验 Authorization Bearer == process.env.CRON_SECRET        │
│      不通过 → 401 + return                                      │
│   ② 读 query.type (默认 all)                                    │
│   ③ POST {BACKEND_BASE_URL}/api/seo/cron-trigger?type=<type>     │
│      Header: X-Secret: process.env.SEO_PUSH_SECRET              │
│      超时: 55s                                                  │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 后端 Koa (Phase 2 实现)                                          │
│   path: /api/seo/cron-trigger                                   │
│   中间件: 校验 X-Secret == process.env.SEO_PUSH_SECRET           │
│   业务: 查 seo_url_list 表 → 调 4 引擎 → 写 seo_push_log → 返回 │
│   鉴权失败: 40302                                                │
│   部分失败: 50003 (data.engines[].fail 非 0)                    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Vercel 环境变量清单

### 2.1 必配项

| 环境变量 | 说明 | 示例值 | 建议生成方式 |
|---------|------|--------|--------------|
| `CRON_SECRET` | Vercel Cron 触发 Function 时注入的 Bearer Token，需在 Vercel Project Settings → Environment Variables 配置 | `cron_5f8e9a...`（>=32 字符随机） | `openssl rand -hex 32` |
| `BACKEND_BASE_URL` | 后端 Koa 公网地址，Function 调后端用 | `https://api.yourdomain.com` | 后端部署完成后填实际域名 |
| `SEO_PUSH_SECRET` | Function → 后端二次校验的 X-Secret 值，**需与后端 env 的同名变量完全一致** | `seo_push_3b7c...`（>=32 字符随机） | `openssl rand -hex 32`，与 `CRON_SECRET` 不同 |

> **重要**：
> 1. 三个变量都要同时配在 Vercel Project Settings → Environment Variables，覆盖 Production / Preview / Development 三个环境。
> 2. `CRON_SECRET` 与 `SEO_PUSH_SECRET` 应**使用不同的随机值**。前者防 Vercel URL 被恶意调用，后者防后端 URL 被恶意调用。
> 3. 后端 Koa 也要配置 `SEO_PUSH_SECRET`（同名同值），由 Phase 2 后端开发者配置。
> 4. 若实在不想配两个 Secret，`SEO_PUSH_SECRET` 缺省时会 fallback 到 `CRON_SECRET`，但**强烈建议分开**。

### 2.2 可选项

| 环境变量 | 说明 | 默认值 |
|---------|------|--------|
| `CRON_TYPE` | Function 默认推送类型 | `all`（也可设 `bing` / `indexnow` / `yandex` / `google_sitemap`，但 Vercel Hobby 计划只有 1 个 cron，所以本项目固定 `all`） |

### 2.3 配置步骤

1. 打开 Vercel Dashboard → Project → Settings → Environment Variables
2. 添加以下 3 个变量（**全部 3 个环境** Production / Preview / Development）：
   - `CRON_SECRET` = `<openssl rand -hex 32>` 的输出
   - `BACKEND_BASE_URL` = `https://api.yourdomain.com`（替换为实际后端域名）
   - `SEO_PUSH_SECRET` = `<openssl rand -hex 32>` 的另一个输出
3. 点击 Save
4. **重新部署** Project（环境变量变更需要新部署才生效）

### 2.4 后端环境变量（Phase 2 后端开发者需配）

后端 Koa 也要在部署机器（Docker / PM2 / 容器）配：

| 环境变量 | 说明 | 值来源 |
|---------|------|--------|
| `SEO_PUSH_SECRET` | 与 Vercel 的 `SEO_PUSH_SECRET` **完全相同** | Vercel Dashboard 配置的值同步给后端运维 |

---

## 3. 鉴权链详解（双层校验）

### 3.1 第一层：Vercel Cron → Function

| 角色 | 行为 |
|------|------|
| Vercel Cron 调度器 | 到达 `0 2 * * *` 时，向 `/api/cron/seo-push?type=all` 发 GET 请求，自动注入 `Authorization: Bearer <CRON_SECRET>`（值取自 Vercel Project Settings → Environment Variables 的 `CRON_SECRET`） |
| Function `api/cron/seo-push.ts` | 读取 `req.headers.authorization`，提取 Bearer Token，与 `process.env.CRON_SECRET` 严格比较；不通过返 401 |
| 手动触发（调试用） | curl 时手动加 `-H "Authorization: Bearer <CRON_SECRET>"` 或 `-H "X-Secret: <CRON_SECRET>"`（Function 也兼容 X-Secret header，方便测试） |

```bash
# 手动触发测试（本地不可用，Vercel Function 仅在部署后可用）
curl -X GET "https://your-vercel-domain.vercel.app/api/cron/seo-push?type=all" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

### 3.2 第二层：Function → 后端

| 角色 | 行为 |
|------|------|
| Function | 鉴权通过后，向 `${BACKEND_BASE_URL}/api/seo/cron-trigger?type=<type>` 发 POST 请求，注入 `X-Secret: <SEO_PUSH_SECRET>` |
| 后端中间件（Phase 2 实现） | 读取 `req.headers['x-secret']`，与 `process.env.SEO_PUSH_SECRET` 严格比较；不通过返 40302 |

### 3.3 为什么需要双层校验

1. **Vercel Function URL 一旦泄露**，攻击者可直接 curl 触发 Function。Function 第一层校验能挡掉大部分。
2. **后端 URL 也可能被泄露**（比如开发同事把后端 URL 贴到 Slack）。Function → 后端的 X-Secret 校验保证攻击者必须同时拿到 Vercel 和后端的 Secret。
3. **Vercel Bearer Token 可能被中间人嗅探**（虽然罕见）。X-Secret 是 Function → 后端的二次握手，攻击者必须同时拿到 Vercel CRON_SECRET 才能伪造完整的鉴权链。

### 3.4 失败响应规范

Function 自身的响应格式（不强制 `{ code, success, msg, data }`，因为 Vercel Cron 只看 HTTP 状态码）：

```typescript
interface CronHandlerResponse {
  success: boolean         // Function 整体是否成功
  triggered: boolean       // 是否成功调达后端
  summary?: {              // 后端汇总（triggered=true 时填充）
    totalUrls: number
    engines: Array<{ engine: string; ok: number; fail: number; durationMs: number }>
    durationMs: number
  }
  error?: string           // 失败时的错误信息
  durationMs: number       // Function 端耗时
  type: string             // 触发类型
  ts: number               // 时间戳（毫秒）
}
```

| HTTP 状态码 | 含义 | 何时返 |
|------------|------|--------|
| 200 | Function + 后端都成功 | 正常 cron 触发成功 |
| 401 | 鉴权失败（CRON_SECRET 不匹配） | 攻击 / 配置错 |
| 500 | Function 内部异常（env 没配 / 后端不可达 / 后端返 5xx） | 后端未实现 / 网络问题 / DB 连不上 |
| 500 + code:40302 | 后端鉴权失败 | SEO_PUSH_SECRET 两端不一致 |

---

## 4. Cloudflare 兼容配置

### 4.1 vercel.json headers 配置

| 路径 | Cache-Control | 原因 |
|------|---------------|------|
| `/api/cron/(.*)` | `no-store, no-cache, must-revalidate, proxy-revalidate` | cron 必须实时执行，绝不能命中 Cloudflare 边缘缓存 |
| `/api/seo/sitemap.xml` | `no-store, no-cache, must-revalidate` | sitemap 必须每次回源拉取最新 URL 列表 |
| `/landing/(.*)` | `public, max-age=0, must-revalidate` | landing 页 prerender 产物可缓存，但每次回源验证（防止内容变更后用户看不到） |

> 注：`/api/seo/sitemap.xml` 当前由 Phase 2 后端实现，本阶段 Function 不直接处理。本表是预留给 Phase 2 的配置，vercel.json 已加好。

### 4.2 Cloudflare 端额外配置（建议）

Phase 3 之后，在 Cloudflare Dashboard 加 3 条 Cache Rule：

```
Rule 1: cron 强制 bypass
  Expression: http.request.uri.path matches "^/api/cron/"
  Action: Cache eligibility → Bypass

Rule 2: sitemap 强制 bypass
  Expression: http.request.uri.path eq "/api/seo/sitemap.xml"
  Action: Cache eligibility → Bypass

Rule 3: Vercel Cron 响应避免所有缓存
  Expression: http.request.uri.path matches "^/api/cron/" and http.request.method eq "GET"
  Action: Cache eligibility → Bypass
```

### 4.3 IndexNow Key 文件（Phase 2 提示）

Phase 2 后端生成 IndexNow key 时，需要把 `{key}.txt` 文件放在前端能访问的位置。Cloudflare 默认缓存 `*.txt`，需要单独配 Cache Rule bypass（详见参考文档 §8.3）。

---

## 5. 失败处理与监控

### 5.1 当前阶段（Hobby + 无后端）的预期失败

| 场景 | 表现 |
|------|------|
| 配置正确，后端未实现 | Function 返 500 `error: "backend unreachable"` 或 `backend HTTP 404` / `500`，属正常 |
| 配置错误（CRON_SECRET 没配） | Function 返 500 `error: "CRON_SECRET not configured"` |
| 配置错误（BACKEND_BASE_URL 没配） | Function 返 500 `error: "BACKEND_BASE_URL not configured"` |
| 鉴权失败 | Function 返 401 `error: "unauthorized"` |
| 后端不可达 | Function 返 500 `error: "backend unreachable: ..."` |
| 后端返非 JSON | Function 返 500 `error: "backend returned non-JSON"` |
| 后端返 code:40302 | Function 返 401（透传鉴权失败状态） |
| 后端返 code:50003 | Function 返 500，但 `summary` 里有详细 engines 失败明细 |

### 5.2 Vercel Dashboard 监控入口

- **Functions Logs**：Vercel Dashboard → Project → Logs → Functions，搜索 `cron/seo-push`
- **Cron Jobs History**：Vercel Dashboard → Project → Settings → Cron Jobs，看到每次触发的状态（成功/失败/耗时）
- **错误告警**：Vercel Pro 计划支持失败时邮件告警；Hobby 计划需自行接 Sentry（Phase 5）

### 5.3 Phase 5 待补

- 飞书告警通道（Function 内调 webhook）
- Sentry 接入（Function 与后端都接入）
- 失败任务自动重试（Function 内指数退避）

---

## 6. 与 Phase 1 / Phase 2 的衔接

### 6.1 Phase 1 → Phase 3

Phase 1 已经把 `dist/admin/` 部署到 Vercel，prerender 产物对搜索引擎天然友好。Phase 3 在 Vercel 上加 cron，不会影响 Phase 1 的静态资源。

### 6.2 Phase 3 → Phase 2

Phase 2 后端开发者需要：

1. 实现 `/api/seo/cron-trigger` 接口（详见 §7 接口契约）
2. 在后端 env 配 `SEO_PUSH_SECRET`（与 Vercel 一致）
3. 在后端 CORS 白名单放行 Vercel 域名（可选，服务器端 fetch 不受 CORS 限制）
4. 写一个集成测试：手动 curl Vercel Function URL，验证后端能被触达

### 6.3 Phase 3 → Phase 4

Phase 4 SSG 公开简历时，也需要 Function 调后端 `/api/seo/public-urls` 拉 URL 列表，鉴权用 `X-Build-Token: <SEO_BUILD_SECRET>`（与 `SEO_PUSH_SECRET` 区分，避免一个 Secret 多用）。本阶段不实现。

### 6.4 Phase 3 → Phase 5

Phase 5 后台「SEO 推送」页面的「立即推送」按钮，调 `/api/seo/push`（管理接口，双 Token），不走本 cron 链路。

---

## 7. Phase 2 接口契约（后端 `/api/seo/cron-trigger`）

> 本节是给 Phase 2 后端开发者的契约文档，Function 内已写 TODO 注释引用本节。

### 7.1 请求

| 维度 | 规格 |
|------|------|
| 方法 | `POST`（也可接受 `GET`，POST 更标准） |
| URL | `<BACKEND_BASE_URL>/api/seo/cron-trigger?type=<type>` |
| Query `type` | `all` \| `bing` \| `indexnow` \| `yandex` \| `google_sitemap`，默认 `all` |
| Header `X-Secret` | `<SEO_PUSH_SECRET>`，必填，与后端 env 同名变量严格匹配 |
| Header `X-Cron-Type` | 与 query.type 同值，备选 |
| Body | 可空，若传 JSON 则仅作日志记录 |

### 7.2 响应（成功）

```json
{
  "code": 0,
  "success": true,
  "msg": "cron 推送完成",
  "data": {
    "totalUrls": 256,
    "engines": [
      { "engine": "google_sitemap", "ok": 1, "fail": 0, "durationMs": 234 },
      { "engine": "bing", "ok": 256, "fail": 0, "durationMs": 4521 },
      { "engine": "indexnow", "ok": 256, "fail": 2, "durationMs": 8901 },
      { "engine": "yandex", "ok": 256, "fail": 0, "durationMs": 3210 }
    ],
    "durationMs": 17866
  }
}
```

### 7.3 错误码

| code | msg | 含义 | HTTP 状态 |
|------|-----|------|-----------|
| 40302 | Cron 鉴权失败 | X-Secret 缺失或不匹配 | 403 |
| 50003 | 推送过程中部分引擎失败 | 见 data.engines[].fail | 200（业务层错误） |
| 50001 | 引擎 API 调用失败 | 上游搜索引擎报错 | 500 |
| 50002 | 引擎配置缺失 | 后端 env 中未配置对应 API Key | 500 |

### 7.4 后端实现建议（Phase 2 任务）

```
backend/apps/crossPlatformBackend/src/
├── middleware/
│   └── seoCronAuth.ts          # X-Secret 校验中间件
├── controller/
│   └── SeoController.ts        # 新增 cronTrigger 方法
├── service/
│   └── seo/
│       ├── SeoCronService.ts   # 编排：从 url_list 拉 → 调引擎 → 写日志
│       ├── engines/
│       │   ├── BingEngine.ts
│       │   ├── IndexNowEngine.ts
│       │   ├── YandexEngine.ts
│       │   └── GoogleSitemapEngine.ts
│       └── SitemapGenerator.ts
├── repository/
│   └── SeoUrlRepository.ts
└── schema/
    ├── SeoPushLog.ts
    └── SeoUrlList.ts
```

中间件逻辑（伪代码）：

```typescript
// middleware/seoCronAuth.ts
export async function seoCronAuth(ctx: Context, next: Next) {
  const expected = process.env.SEO_PUSH_SECRET
  if (!expected) {
    ctx.status = 500
    ctx.body = { code: 50002, success: false, msg: 'SEO_PUSH_SECRET not configured', data: null }
    return
  }
  const provided = ctx.headers['x-secret']
  if (provided !== expected) {
    ctx.status = 403
    ctx.body = { code: 40302, success: false, msg: 'Cron 鉴权失败', data: null }
    return
  }
  await next()
}
```

### 7.5 函数层对后端契约的容错

本 Function 对后端实现做了以下容错：

| 后端情况 | Function 表现 |
|---------|--------------|
| 后端返 200 + 合法 JSON | Function 透传 status + body |
| 后端返 200 + 非合法 JSON | Function 返 500 `error: "backend returned non-JJSON"` |
| 后端返 4xx | Function 返 500 `error: "backend HTTP <status>"`，日志记录原始 msg |
| 后端返 5xx | 同上 |
| 后端不可达（timeout / DNS 失败） | Function 返 500 `error: "backend unreachable: <err>"` |
| 后端返 code:40302 | Function 透传 401，便于 Vercel Cron history 显示鉴权失败 |

---

## 8. 测试方法

### 8.1 本地开发测试

Vercel Function **无法在本地直接运行**（Vercel CLI 才能模拟）。但可以模拟 Function 的核心逻辑：

```bash
# 安装 Vercel CLI（内网环境可能需要代理，已知 .npmrc 有私有代理配置）
pnpm dlx vercel@latest dev
```

启动后会提示登录 Vercel 账号，按流程走完即可在本地访问 `http://localhost:3000/api/cron/seo-push?type=all`。

### 8.2 部署后手动触发

```bash
# 准备变量
export VERCEL_DOMAIN="your-vercel-domain.vercel.app"
export CRON_SECRET="<从 Vercel Dashboard 复制的值>"

# 鉴权方式 1：Authorization Bearer
curl -X GET "https://${VERCEL_DOMAIN}/api/cron/seo-push?type=all" \
  -H "Authorization: Bearer ${CRON_SECRET}"

# 鉴权方式 2：X-Secret header（Function 也兼容）
curl -X GET "https://${VERCEL_DOMAIN}/api/cron/seo-push?type=all" \
  -H "X-Secret: ${CRON_SECRET}"

# 期望响应（后端未实现时）
{
  "success": false,
  "triggered": false,
  "error": "backend unreachable: fetch failed",
  "durationMs": 1234,
  "type": "all",
  "ts": 1750680000000
}

# 期望响应（后端已实现且成功时）
{
  "success": true,
  "triggered": true,
  "summary": { "totalUrls": 256, "engines": [...], "durationMs": 17866 },
  "durationMs": 18000,
  "type": "all",
  "ts": 1750680000000
}
```

### 8.3 鉴权失败测试

```bash
# 故意传错 secret
curl -X GET "https://${VERCEL_DOMAIN}/api/cron/seo-push?type=all" \
  -H "Authorization: Bearer wrong-secret"

# 期望：401 unauthorized
{
  "success": false,
  "triggered": false,
  "error": "unauthorized",
  "durationMs": 5,
  "type": "all",
  "ts": 1750680000000
}
```

### 8.4 Vercel Dashboard 自检

部署后 5 分钟内，到 Vercel Dashboard → Project → Settings → Cron Jobs：

- 应看到 cron job `/api/cron/seo-push?type=all`
- schedule 显示 `0 2 * * *`
- status 至少有一行执行历史（**注意**：Vercel Cron Hobby 计划要等到下个 UTC 02:00 才触发，本地测试需要手动 curl）

### 8.5 Cloudflare 缓存命中验证

```bash
# 第 1 次请求
curl -I "https://${VERCEL_DOMAIN}/api/cron/seo-push?type=all&ts=$(date +%s)"

# 应看到：
# Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate
# CF-Cache-Status: BYPASS （如果 Cloudflare 已配 Cache Rule）
# age: 0
```

### 8.6 错误日志查看

Vercel Dashboard → Project → Logs → 搜索 `cron/seo-push`：

```
[cron/seo-push] triggering backend { type: 'all', backendUrl: '...', ts: ... }
[cron/seo-push] backend fetch failed { err: 'fetch failed', type: 'all', ts: ... }
```

---

## 9. 文件清单

### 9.1 本阶段新增 / 修改

| 文件 | 性质 | 行数 | 说明 |
|------|------|------|------|
| `file:///Z:/utils/frontApps/api/cron/seo-push.ts` | **新增** | ~250 | Vercel Serverless Function，双层鉴权 + 转发后端 |
| `file:///Z:/utils/frontApps/vercel.json` | **修改** | +30 行 | 加 crons 字段 + 3 个 headers（cron / sitemap / landing） |

### 9.2 已存在但本阶段未修改

| 文件 | 说明 |
|------|------|
| `file:///Z:/utils/frontApps/api/proxy.js` | 已有通用 API 代理，本阶段不动 |
| `file:///Z:/utils/frontApps/apps/admin/vite.config.ts` | Phase 1 已改，本阶段不动 |
| `file:///Z:/utils/frontApps/apps/admin/src/composables/useSeoMeta.ts` | Phase 1 已写，本阶段不动 |

### 9.3 Phase 2 待新增（后端）

| 文件 | 说明 |
|------|------|
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/middleware/seoCronAuth.ts` | X-Secret 中间件 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/controller/SeoController.ts` | cronTrigger 方法 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/service/seo/SeoCronService.ts` | cron 业务编排 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/service/seo/engines/*` | 4 个引擎封装 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/schema/SeoPushLog.ts` | 日志表 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/schema/SeoUrlList.ts` | URL 列表表 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/repository/SeoUrlRepository.ts` | 数据访问 |

### 9.4 Phase 5 待新增（前端 + 后端）

| 文件 | 说明 |
|------|------|
| `file:///Z:/utils/frontApps/apps/admin/src/views/seeting/seo/index.tsx` | 后台 SEO 推送页面 |
| `file:///Z:/utils/backend/apps/crossPlatformBackend/src/utils/feishuAlert.ts` | 飞书告警通道 |

---

## 10. 已知设计取舍

| 取舍 | 说明 | 影响 |
|------|------|------|
| Function 端不实现退避重试 | 一次失败就返 500，让 Vercel Dashboard 报错，便于监控 | 偶发网络抖动会触发告警；Vercel Cron Hobby 计划不自动重试，需 Phase 5 Sentry 接入后人工补推 |
| 不切 Edge Runtime | 用 Node.js 18，便于 fetch 后端用 AbortController | Edge Runtime 冷启动更快但 fetch 后端 API 可能受限制 |
| 默认 cron 频率每天 1 次 | Hobby 计划限制 + 业务量级 | 月度 URL 增量 < 1000 时足够；如需更频繁升级 Pro |
| Function timeout 设 55s | 给后端 50s + 网络 5s | 后端推送 500 条 URL 大概 10-20s，留足余量 |
| 不缓存 Function 响应 | 强制 no-store | 每次 cron 必跑，符合预期 |
| Secret 不进前端 bundle | 仅 Vercel env | 即使前端代码泄露也拿不到 Secret |
| SEO_PUSH_SECRET 默认 fallback 到 CRON_SECRET | 方便临时配置 | 强烈建议分开两个值 |

---

## 11. 风险与注意

| 风险 | 应对 |
|------|------|
| Vercel Hobby 计划 Cron 限制每天 1 次 | 单 handler + type 参数分支；如需多 cron 升级 Pro |
| Vercel Hobby 计划 Function timeout 10s | 当前业务量小（256 URL）足够；如推送量大升级 Pro 或改 Edge Runtime |
| Cloudflare 边缘缓存 cron 响应 | vercel.json headers + Cloudflare Cache Rule 双保险 |
| 后端重启期间 cron 触发 | Function 返 500，Vercel Dashboard 显示失败；运维收到告警后手动重试 |
| Secret 泄露 | 立即在 Vercel Dashboard 轮换 `CRON_SECRET` 和 `SEO_PUSH_SECRET`，并同步给后端运维 |
| 后端 SEO_PUSH_SECRET 配错 | Function 透传 401，便于 Vercel Cron history 显示鉴权失败 |
| Vercel 注入 Authorization 但用户代码没读对 | 本 Function 用 `req.headers.authorization`（小写），兼容 Vercel 与 RFC |

---

## 12. 后续步骤

1. **本阶段（Phase 3）部署**：
   - 用户在 Vercel Dashboard 配 3 个环境变量（§2.1）
   - Vercel 自动读取 `vercel.json` 配 cron
   - 部署后手动 curl 验证 Function 返回（后端未实现会返 500，符合预期）

2. **Phase 2 启动**：
   - 后端开发者按 §7 接口契约实现 `/api/seo/cron-trigger`
   - 后端运维配 `SEO_PUSH_SECRET`（与 Vercel 同值）
   - 联调：手动 curl Vercel Function URL，验证后端能收到请求

3. **Phase 5 启动**：
   - 接入飞书告警（Function 内调 webhook）
   - 后台 SEO 推送页（独立接口，不走本 cron 链路）

---

## 附录 A：相关文档索引

| 文档 | 路径 | 用途 |
|------|------|------|
| 主需求文档 | [SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md) | 5 阶段路径、API 契约、数据模型、风险 |
| 推送引擎参考 | [SEO推送引擎API规格参考.md](./SEO推送引擎API规格参考.md) | Bing / IndexNow / Yandex / sitemap / Vercel 速查 |
| Phase 1 实施记录 | [SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md) | prerender + useSeoMeta + index.html 改动 |
| Phase 1 Prerender 记录 | [Phase1-Prerender-实施记录.md](./Phase1-Prerender-实施记录.md) | prerender 单独的实施细节 |
| Vercel Cron Jobs 文档 | https://vercel.com/docs/cron-jobs | crons 字段官方规范 |
| Vercel Functions 文档 | https://vercel.com/docs/functions | api/ 目录约定 |

---

## 附录 B：变更日志

| 日期 | 变更内容 | 作者 |
|------|---------|------|
| 2026-06-23 | 初始创建（Phase 3 框架 + Function + 部署文档） | AI（CC） |

---

> 文档结束。
> 下一步：
> 1. 用户按 §2.1 配 Vercel 环境变量
> 2. 部署到 Vercel，手动 curl 验证 Function 返 500 + 后端不可达（属预期）
> 3. 启动 Phase 2 后端实现 `/api/seo/cron-trigger`