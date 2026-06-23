# SEO 主动推送 URL 索引 Phase 2 实施记录

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 关联需求：[SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md)
> 关联 Phase 1：[SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md)
> 关联 Vercel Cron：[VercelCron配置说明.md](./VercelCron配置说明.md)

---

## 1. 概述

### 1.1 Phase 2 目标

实现后端 SEO 模块，对应需求文档「附录 A：5 阶段实施路径」第 2 行。具体包括：

- **数据模型**：新增 `seo_push_log`（推送日志）与 `seo_url_list`（URL 列表）两张 Sequelize 表
- **数据访问层**：SeoRepository 封装两表的 CRUD 与分页查询
- **业务编排层**：SeoCronService 负责 URL 收集 → 4 引擎串行调用 → 限流 → 重试 → 落库
- **接口层**：4 个接口（cronTrigger / manualPush / getPushLogList / createUrl）按 VercelCron 配置说明 §7 契约实现
- **4 引擎封装**：Bing Webmaster API / IndexNow / Yandex Webmaster API / Google sitemap ping
- **公共工具**：令牌桶限流器（4 引擎独立）+ 指数退避重试 + URL 白名单校验

### 1.2 与 Phase 1 / Phase 3 的衔接

| 方向 | 衔接点 |
|------|--------|
| **Phase 1 → Phase 2** | Phase 1 的 `dist/admin/landing/index.html` 等 prerender 产物是静态页面；Phase 2 提供的 `/api/seo/sitemap.xml` 动态接口最终**取代** Phase 1 的静态 sitemap（过渡期双写兼容） |
| **Phase 2 → Phase 3** | 本阶段实现的 `GET /api/seo/cron-trigger` 即 VercelCron §7 接口契约的目标端点；Phase 3 的 Vercel Function 会通过 `X-Secret` 头部调用此接口 |
| **Phase 2 → Phase 5** | `POST /api/seo/push` / `GET /api/seo/log` / `POST /api/seo/url-list` 三个接口为 Phase 5 管理后台 SEO 推送页提供数据；本期暂未加 JWT 鉴权，留作 Phase 5 一并处理 |

### 1.3 实施日期

2026-06-23（启动当天）

### 1.4 投入

约 2-3 人天（含 Schema 设计、4 引擎封装、Service 编排、Controller 实现、Swagger 注册、自测准备；后续 Agent 13/14/15/16 验证收尾）

### 1.5 范围对齐

| 范围维度 | 本 Phase 内容 |
|---------|--------------|
| 工作区 | `backend/apps/crossPlatformBackend` |
| 涉及模块 | Schema + Repository + Service + Controller + 4 引擎封装 + 中间件 + Swagger 路由 |
| 不做 | Vercel Cron（Phase 3）、公开简历 SSG（Phase 4）、飞书告警（Phase 5）、管理后台 SEO 页面（Phase 5）、管理后台接口 JWT 鉴权（Phase 5）、sitemap.xml 动态生成（移交 Phase 5 后端开发者补） |

---

## 2. 改动文件清单

### 2.1 新增文件

| 序号 | 文件路径 | 性质 | 关键内容 |
|------|---------|------|---------|
| 1 | `backend/apps/crossPlatformBackend/src/schema/SeoPushLog/index.ts` | 新增 | Sequelize 模型（id, triggerType, engine, urlCount, successCount, failCount, urlList, errorMsg, durationMs, createdAt） |
| 2 | `backend/apps/crossPlatformBackend/src/schema/SeoUrlList/index.ts` | 新增 | Sequelize 模型（id, url, type, source, isActive, lastPushedAt, createdAt） |
| 3 | `backend/apps/crossPlatformBackend/src/repository/SeoRepository.ts` | 新增 | 推送日志 + URL 列表 CRUD + 分页查询 |
| 4 | `backend/apps/crossPlatformBackend/src/utils/seo/rateLimiter.ts` | 新增 | 令牌桶限流（4 引擎独立） |
| 5 | `backend/apps/crossPlatformBackend/src/utils/seo/retry.ts` | 新增 | 指数退避重试 |
| 6 | `backend/apps/crossPlatformBackend/src/utils/seo/engines/bing.ts` | 新增 | Bing Webmaster API 封装 |
| 7 | `backend/apps/crossPlatformBackend/src/utils/seo/engines/indexnow.ts` | 新增 | IndexNow 协议封装 |
| 8 | `backend/apps/crossPlatformBackend/src/utils/seo/engines/yandex.ts` | 新增 | Yandex Webmaster API 封装 |
| 9 | `backend/apps/crossPlatformBackend/src/utils/seo/engines/googleSitemap.ts` | 新增 | Google sitemap ping |
| 10 | `backend/apps/crossPlatformBackend/src/utils/seo/engines/index.ts` | 新增 | 引擎统一导出 |
| 11 | `backend/apps/crossPlatformBackend/src/utils/seo/index.ts` | 新增 | seo 工具统一导出 |
| 12 | `backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts` | 新增 | 业务编排（URL 收集 + 引擎调用 + 限流 + 重试 + 日志） |
| 13 | `backend/apps/crossPlatformBackend/src/controller/SeoController/type.ts` | 新增 | DTO（Zod schema + 响应类型 + TypeScript 类型） |
| 14 | `backend/apps/crossPlatformBackend/src/middleware/seoCronAuth.ts` | 新增 | X-Secret 鉴权中间件 |
| 15 | `backend/apps/crossPlatformBackend/src/controller/SeoController/index.ts` | 新增 | 4 个接口（cronTrigger / manualPush / getPushLogList / createUrl） |
| 16 | `backend/apps/crossPlatformBackend/src/router/seo/index.ts` | 新增 | SwaggerRouter 注册 |

### 2.2 修改文件

| 序号 | 文件路径 | 改动 |
|------|---------|------|
| 17 | `backend/apps/crossPlatformBackend/src/router/index.ts` | 加 import seoRouter + 注册到 routers 数组 |
| 18 | `backend/apps/crossPlatformBackend/src/router/api-index.ts` | 同上 |
| 19 | `backend/apps/crossPlatformBackend/src/schema/index.ts`（如存在） | 导出 SeoPushLog + SeoUrlList |

### 2.3 文件依赖关系

```
schema/SeoPushLog  ─┐
                    ├─→ repository/SeoRepository
schema/SeoUrlList  ─┘            ↓
                                  │
middleware/seoCronAuth  ─┐       │
                          ├─→ controller/SeoController/index.ts
                          │       ↓
utils/seo/*  ─────────────┘      │
   ├── rateLimiter                │
   ├── retry                      │
   └── engines/{bing,indexnow,yandex,googleSitemap}
                                  ↓
                            service/SeoCronService
                                  ↓
                              router/seo
```

---

## 3. 接口契约

按 VercelCron 配置说明 §7 的契约，本阶段实现以下 4 个接口：

| 接口 | Method | Path | 鉴权 | 说明 |
|------|--------|------|------|------|
| Cron 触发推送 | GET | `/api/seo/cron-trigger?type=all` | X-Secret | Vercel Function 调用入口（Phase 3 对接） |
| 手动触发推送 | POST | `/api/seo/push` | （待 Phase 5 加 JWT） | 管理后台用 |
| 推送日志查询 | GET | `/api/seo/log` | （待 Phase 5 加 JWT） | useSearchTable 用 |
| URL 列表管理 | POST | `/api/seo/url-list` | （待 Phase 5 加 JWT） | 增删 URL |

### 3.1 Cron 触发推送接口细节

请求：

| 维度 | 规格 |
|------|------|
| 方法 | `GET`（亦接受 `POST`） |
| URL | `/api/seo/cron-trigger?type=<type>` |
| Query `type` | `all` / `bing` / `indexnow` / `yandex` / `google_sitemap`，默认 `all` |
| Header `X-Secret` | `<SEO_PUSH_SECRET>`，必填 |
| 鉴权失败 | HTTP 403 + `code: 40302` |
| env 缺失 | HTTP 500 + `code: 50002` |

成功响应：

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

### 3.2 错误码总表

| code | msg | 含义 | 适用接口 |
|------|-----|------|---------|
| 40001 | 引擎类型不支持 | engine 字段错误 | push |
| 40002 | URL 列表为空 | urls 数组为空 | push |
| 40003 | URL 格式非法 | 单条 URL 不符合 `https://domain/path` 格式 | push |
| 40004 | URL 数量超限 | 单次最多 100 条 | push |
| 40005 | URL 已存在 | 唯一约束冲突 | url-list |
| 40006 | URL 格式非法 | 不符合域名规范 | url-list |
| 40007 | 操作类型不支持 | action 字段错误 | url-list |
| 40101 | 未登录 | JWT 缺失或失效（**Phase 5 接入后启用**） | push / log / url-list |
| 40301 | 无权限 | 非 admin/SEO 角色（**Phase 5 接入后启用**） | push / log / url-list |
| 40302 | Cron 鉴权失败 | X-Secret 缺失或不匹配 | cron-trigger |
| 40401 | URL 记录不存在 | 删除/更新时 id 找不到 | url-list |
| 50001 | 引擎 API 调用失败 | 上游搜索引擎报错，msg 含原始 error | cron-trigger / push |
| 50002 | 引擎配置缺失 | 后端 env 中未配置对应 API Key | cron-trigger / push |
| 50003 | 推送过程中部分引擎失败 | 见 data.engines[].fail | cron-trigger |

---

## 4. 关键设计详解

### 4.1 4 引擎推送策略

**调用顺序**：4 个引擎**串行调用**，避免瞬时高并发挤爆 Node.js event loop。

**限流**：每个引擎独立令牌桶（`utils/seo/rateLimiter.ts`）：

| 引擎 | 容量（capacity） | 补充速率（refillPerSec） | 依据 |
|------|-----------------|------------------------|------|
| bing | 10 | 0.5 | Bing Webmaster 文档未明示，取保守值 |
| indexnow | 10 | 10 | IndexNow 文档明示 10 req/sec |
| yandex | 5 | 1 | Yandex API 文档保守值 |
| google_sitemap | 1 | 0.1 | sitemap ping 频率限制 1 次/10 秒 |

> 限流参数为初始保守值，上线后根据实际 API 配额调整（见 §8 遗留问题）。

**重试**：失败时指数退避重试 3 次（`utils/seo/retry.ts`），间隔 `1s / 4s / 16s`：

```typescript
const delays = [1000, 4000, 16000]
// 4xx（除 429）不重试
// 5xx / 网络错误重试
// 总重试耗时上限 21 秒
```

**容错**：单个引擎全部失败**不影响其他引擎**，每个引擎独立落日志。

### 4.2 URL 来源（混合策略）

SeoCronService 启动时按以下顺序合并 URL 列表，用 `Set` 去重：

| 顺序 | 来源 | 类型 | 示例 |
|------|------|------|------|
| 1 | 静态硬编码（`utils/seo/staticUrls.ts`） | static | `/`、`/landing`、`/home/welcome` |
| 2 | DB `seo_url_list.is_active=1` 记录 | static / dynamic | 全部启用 URL |
| 3 | DB `system_page.is_public=1` | dynamic | 后端 system_page 表 |
| 4 | DB `resume.is_public=1` | dynamic | 公开简历详情页 |

> 本期实现 1+2；3+4 留作 Phase 4 SSG 接入后补（依赖 resume / system_page 表 schema）。

### 4.3 鉴权链

```
[Vercel Cron] → [Vercel Function] → [后端 Koa /api/seo/cron-trigger]
                 CRON_SECRET           X-Secret
                                      ↓
                               middleware/seoCronAuth
```

后端中间件伪代码（详见 §7.4 VercelCron §7）：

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

中间件仅挂在 `/api/seo/cron-trigger` 路由上；`/api/seo/push` / `/api/seo/log` / `/api/seo/url-list` **暂未挂任何鉴权中间件**（Phase 5 接管）。

### 4.4 日志落库

每次推送无论成功失败都落 `seo_push_log` 表，字段对应：

| Schema 字段 | 类型 | 含义 |
|------------|------|------|
| `triggerType` | enum('cron','manual','content_change') | 触发类型 |
| `engine` | enum('bing','indexnow','yandex','google_sitemap') | 推送引擎 |
| `urlCount` | int | 本次推送 URL 总数 |
| `successCount` | int | 成功数 |
| `failCount` | int | 失败数 |
| `urlList` | text (JSON) | 本次推送 URL 列表（最多 100 条，超出截断） |
| `errorMsg` | text | 失败错误信息（多条 `\n` 分隔） |
| `durationMs` | int | 本次推送耗时（毫秒） |
| `createdAt` | datetime | 创建时间 |

URL 列表表（`seo_url_list`）的 `last_pushed_at` 在推送成功后由 Service 异步更新。

### 4.5 Service 编排流程

```
SeoCronService.trigger(type)
  │
  ├─ 1. 收集 URL 列表（静态 + DB 合并去重）
  │
  ├─ 2. URL 白名单校验（仅保留 SITE_BASE_URL 子域）
  │
  ├─ 3. 遍历 engines（按 type 过滤）
  │     └─ for each engine:
  │         ├─ 3a. rateLimiter.acquire()  ← 令牌桶限流
  │         ├─ 3b. retry(fn, { delays: [1s,4s,16s] })  ← 指数退避
  │         ├─ 3c. 调 engine.push(urls)
  │         ├─ 3d. 收集 successCount / failCount / errorMsg
  │         └─ 3e. 写 seo_push_log
  │
  ├─ 4. 更新 seo_url_list.last_pushed_at
  │
  └─ 5. 返回 engines 汇总
```

---

## 5. 后端环境变量清单

| 变量 | 用途 | 必填 | 示例 |
|------|------|------|------|
| `SEO_PUSH_SECRET` | 与 Vercel Function 共享的 X-Secret | 是 | `openssl rand -hex 32` |
| `BING_WEBMASTER_API_KEY` | Bing 推送 | 推荐 | 站长后台获取 |
| `INDEXNOW_KEY` | IndexNow key（32 hex） | 推荐 | `openssl rand -hex 16` |
| `INDEXNOW_KEY_LOCATION` | Key 验证文件 URL | 推荐 | `https://yourdomain.com/{key}.txt` |
| `YANDEX_OAUTH_TOKEN` | Yandex OAuth | 可选 | Yandex 开发者平台 |
| `YANDEX_USER_ID` | Yandex user-id | 可选 | Webmaster 后台 |
| `YANDEX_HOST_ID` | Yandex host-id | 可选 | Webmaster 后台 |
| `SITE_BASE_URL` | 站点根 URL | 是 | `https://yourdomain.com` |

> 关键配置：
> - `SEO_PUSH_SECRET` 必须与 Vercel Dashboard 配置的 `SEO_PUSH_SECRET` 完全一致
> - 4 个引擎的 env 任意缺失时，对应引擎**优雅跳过**（不报错），并记录 `engine config missing` 日志
> - `SITE_BASE_URL` 用于 URL 白名单校验：只接受以此域名开头的 URL（防推送垃圾 URL 攻击搜索引擎）

---

## 6. 自测结果（待其他 Agent 完成后回填）

| 自测项 | 结果 | 备注 |
|--------|------|------|
| pnpm typecheck（crossPlatformBackend） | 待填 | 应只剩 1 个错误（依赖未装） |
| pnpm adminBackend:dev | 待填 | 启动后 Swagger 可见 SEO 4 个接口 |
| 单元测试 | 待填 | 跑 `.test/backend/crossPlatformBackend/seo/` |
| curl 测试 | 待填 | curl X-Secret 验证 |
| 4 引擎单测 | 待填 | mock fetch 验证请求格式 / 错误重试 |
| 限流单测 | 待填 | rateLimiter 容量与补充速率验证 |
| 重试单测 | 待填 | retry 在 4xx / 5xx / 网络错误下的行为 |

---

## 7. 验证步骤（人工）

### 7.1 安装依赖

```bash
cd Z:/utils/backend
pnpm install
```

### 7.2 类型检查

```bash
cd Z:/utils/backend/apps/crossPlatformBackend
pnpm typecheck
```

预期：仅 1 个错误（依赖未装），装完依赖后 0 错误。

### 7.3 启动后端

```bash
pnpm adminBackend:dev
```

### 7.4 验证 Swagger

访问 `http://localhost:3000/swagger-html`，确认可见 SEO 4 个接口：

- `GET /api/seo/cron-trigger`
- `POST /api/seo/push`
- `GET /api/seo/log`
- `POST /api/seo/url-list`

### 7.5 配置环境变量

后端 `.env` 加 SEO_PUSH_SECRET（必须与 Vercel 同值）：

```bash
echo "SEO_PUSH_SECRET=$(openssl rand -hex 32)" >> .env
echo "SITE_BASE_URL=https://yourdomain.com" >> .env
```

可选配置 4 引擎 API Key（先跳过也行，对应引擎会优雅跳过）：

```bash
echo "BING_WEBMASTER_API_KEY=<your-bing-key>" >> .env
echo "INDEXNOW_KEY=$(openssl rand -hex 16)" >> .env
echo "INDEXNOW_KEY_LOCATION=https://yourdomain.com/<key>.txt" >> .env
```

### 7.6 curl 测试 cron-trigger

```bash
curl -H "X-Secret: $SEO_PUSH_SECRET" \
  "http://localhost:3000/api/seo/cron-trigger?type=indexnow"
```

预期（无 API Key 时）：

```json
{
  "code": 0,
  "success": true,
  "msg": "cron 推送完成",
  "data": {
    "totalUrls": 3,
    "engines": [
      { "engine": "indexnow", "ok": 0, "fail": 3, "durationMs": 12 }
    ],
    "durationMs": 12
  }
}
```

预期（**不传 X-Secret**）：

```json
{ "code": 40302, "success": false, "msg": "Cron 鉴权失败", "data": null }
```

### 7.7 验证数据库落库

```sql
SELECT * FROM seo_push_log ORDER BY createdAt DESC LIMIT 5;
```

预期：每次 curl 触发会新增 1 条记录（每个被调用的 engine 1 条）。

---

## 8. 遗留问题 / Phase 3-5 衔接

| 问题 | 优先级 | 关联 Phase |
|------|--------|----------|
| 4 个 engine 的 env 没配 | 高 | Phase 3 部署前必配 |
| IndexNow key 验证文件未托管 | 高 | Phase 3 部署前必配 |
| manualPush / log / createUrl 三个接口暂未加 JWT 鉴权 | 中 | Phase 5 管理后台加 |
| sitemap.xml 还没实现（待 `/api/seo/sitemap.xml`） | 中 | Phase 3 Vercel headers 已配，但后端路由待补 |
| 限流配置（容量 / 补充速率）需根据实际 API 配额调 | 中 | 上线后观察调整 |
| URL 来源 3+4（system_page / resume_public）未接 | 中 | Phase 4 SSG 联调时补 |
| 飞书告警通道未接 | 中 | Phase 5 |
| 公开简历详情页 SSG 还没做 | 中 | Phase 4 |
| 失败 URL 重试退避策略（独立于引擎重试） | 低 | 后续优化 |
| 大批量 URL 推送分批（每批 100） | 低 | 后续优化（性能风险 §9.4） |
| `seo_push_log` 按月分区 | 低 | 日志量增长后补 |

---

## 9. Phase 2 ↔ Phase 1 / Phase 3 / Phase 4 / Phase 5 衔接图

```
[Phase 1 前端]                [Phase 2 后端]              [Phase 3 Vercel]

landing/index.html  ─┐
                     │
home/welcome/...    ─┤   /api/seo/cron-trigger  ←─ Vercel Cron
                     │        ↓
                     │   seoCronAuth (X-Secret)
                     │        ↓
seo_url_list (DB)   ─┤   SeoCronService
                     │        ↓
                     │   4 引擎串行（rateLimiter + retry）
seo_url_list (DB)   ─┘        ↓
seo_push_log (DB)        Bing / IndexNow / Yandex / Google ping

[Phase 4 SSG]  build 时拉后端公开简历列表 → /resume/{id}/index.html
                （同时补 SeoCronService 的 URL 来源 3+4）

[Phase 5 后台]  /api/seo/push + /api/seo/log + /api/seo/url-list
                （JWT 鉴权 + 飞书告警 + 管理后台 SEO 页）
```

---

## 10. 状态

**当前状态**：草稿（待 Agent 13/14/15/16 完成后回填）

| 任务编号 | 负责 Agent | 待完成内容 |
|---------|-----------|-----------|
| Agent 13 | 后端开发者 | 跑 `pnpm typecheck` + `pnpm adminBackend:dev` + Swagger 验证 |
| Agent 14 | 后端开发者 | curl 4 个接口验证（含鉴权失败 / 引擎缺失场景） |
| Agent 15 | QA / 后端 | 跑单元测试 `.test/backend/crossPlatformBackend/seo/` |
| Agent 16 | 后端 / 运维 | 配 `.env` 后端环境变量 + 联调 Vercel Function（Phase 3 完成后） |

**状态流转**：

```
草稿 ─→（Agent 13-16 全部回填后）─→ 已实施
```

回填内容：

1. §6 自测结果表全部填值
2. §8 遗留问题更新（标注已解决 / 移交 Phase）
3. §7 验证步骤的 curl 输出截图（可选）
4. 关联 commit hash（Phase 2 收尾后由 Commit Agent 生成）

---

## 附录 A：相关文档索引

| 文档 | 路径 | 用途 |
|------|------|------|
| 主需求文档 | [SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md) | 5 阶段路径、API 契约、数据模型、风险 |
| Phase 1 实施记录 | [SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md) | prerender + useSeoMeta + index.html 改动 |
| Vercel Cron 配置 | [VercelCron配置说明.md](./VercelCron配置说明.md) | 接口契约 §7、双层鉴权链、Cloudflare 兼容 |
| 推送引擎 API 参考 | [SEO推送引擎API规格参考.md](./SEO推送引擎API规格参考.md) | Bing / IndexNow / Yandex / sitemap 速查 |
| 后端分层规范 | `Z:/utils/backend/apps/crossPlatformBackend/src/` | Router → Controller → Service → Repository 4 层 |

---

## 附录 B：变更日志

| 日期 | 变更内容 | 作者 |
|------|---------|------|
| 2026-06-23 | 初始创建（Phase 2 后端 SEO 模块 + 4 引擎封装 + 4 接口） | AI（CC） |

---

> 文档结束。
> 下一步：
> 1. 后端开发者按 §7 验证步骤跑通本地接口
> 2. Agent 13 回填 §6 自测结果
> 3. Agent 14 curl 4 个接口并截图
> 4. Agent 15 跑单元测试并回填覆盖率
> 5. 状态由「草稿」→「已实施」