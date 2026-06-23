# SEO 主动推送 URL 索引 Phase 4 实施记录

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 关联需求：[SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md)
> 关联 P1：[SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md)
> 关联 P2：[SEO主动推送URL索引Phase2实施记录.md](./SEO主动推送URL索引Phase2实施记录.md)
> 关联 P3：[VercelCron配置说明.md](./VercelCron配置说明.md)

---

## 1. 概述

### 1.1 Phase 4 目标

为每个公开简历/模板生成独立的静态 HTML 页面，让搜索引擎能索引到平台上的每一条公开数据（对应需求文档「附录 A：5 阶段实施路径」第 4 行）：

- Phase 1 已经预渲染了 3 个着陆页（`/`、`/landing`、`/home/welcome`），但**这些是"硬编码"的静态页**，不含后端数据
- Phase 2 已经搭好 `/api/seo/cron-trigger` + `seo_url_list` + `seo_push_log` 骨架（URL 来源 1+2 已实现）
- Phase 3 已经搭好 Vercel Cron → Function → 后端 鉴权链
- **Phase 4 关键缺口**：后端 `resume.is_public=1` 的简历没生成静态 HTML，爬虫抓不到简历详情内容 → 真正的 C 端简历模板长尾流量进不来
- 本阶段做 **Resume 公开列表 + 公开详情** 的 SSG；**Template 待 Phase 4.5**（视后端 Template 模型决定，本项目当前模板数据前端硬编码，暂无后端模型）

### 1.2 v1.0 范围

| 模块 | 状态 |
|------|------|
| 后端 `/api/resume/public-list` 公开简历列表接口 | ✅ 本阶段做 |
| 后端 `/api/resume/public-detail/:id` 公开简历详情接口 | ✅ 本阶段做（**预留**，v1.1 实际不需要，SSG 走列表即可生成详情） |
| 前端 `scripts/ssg.ts` Vite 后置 SSG 钩子 | ✅ 本阶段做（v1.0 手动跑，v1.1 接 closeBundle） |
| 前端 `scripts/ssg-cli.ts` 手动跑 SSG 入口 | ✅ 本阶段做 |
| Template SSG | ❌ Phase 4.5（待后端 Template 模型） |
| Resume 详情页 UI 适配 SSG 渲染 | ⚠️ 需要确认 `/r/:id` 路由对应的实际页面组件（详见遗留问题 #3） |

### 1.3 实施日期

2026-06-23（启动当天）

### 1.4 投入

约 2-3 人天（含后端 2 个公开接口 + Repository 扩展 + DTO 追加 + 前端 SSG 脚本 + Vite 配置调整 + 自测准备；后续 Agent 19/20/21/22 验证收尾）

---

## 2. 改动文件清单

### 2.1 新增文件

| 序号 | 文件路径 | 性质 | 关键内容 |
|------|---------|------|---------|
| 1 | `backend/apps/crossPlatformBackend/src/controller/Resume/PublicController.ts` | 新增 | 2 个公开接口（`GET /api/resume/public-list`、`GET /api/resume/public-detail/:id`），无鉴权中间件 |
| 2 | `backend/apps/crossPlatformBackend/src/router/resume-public/index.ts` | 新增 | SwaggerRouter 注册 `PublicController`，独立 router 模块（与 `/api/resume` 业务路由隔离） |
| 3 | `frontApps/apps/admin/scripts/ssg.ts` | 新增 | Vite 后置 SSG 钩子（拉 `/api/resume/public-list` → 并发 puppeteer 抓 HTML → 写入 `dist/admin/r/{id}/index.html`），限制并发 5，单失败不阻塞 |
| 4 | `frontApps/apps/admin/scripts/ssg-cli.ts` | 新增 | 手动跑 SSG 入口（本地调试用），读 env 调 `ssg.run()` |

### 2.2 修改文件

| 序号 | 文件路径 | 改动 |
|------|---------|------|
| 5 | `backend/apps/crossPlatformBackend/src/controller/Resume/type.ts` | 追加 `ResumePublicListRes` / `ResumePublicDetailRes` DTO（仅返回公开字段，不含 `userId` / `phoneNumber` / `email` / 私人备注） |
| 6 | `backend/apps/crossPlatformBackend/src/repository/ResumeRepository.ts` | 追加 `findPublicList({ limit, offset })` 与 `findPublicById(id)` 方法；强制 `WHERE is_public=1 AND is_deleted=0` |
| 7 | `backend/apps/crossPlatformBackend/src/router/index.ts` | 加 `import resumePublicRouter from './resume-public'` + 注册到 `routers` 数组 |
| 8 | `backend/apps/crossPlatformBackend/src/router/api-index.ts` | 同上（带 `/api` 前缀） |
| 9 | `frontApps/apps/admin/vite.config.ts` | 加 `ssg-hint` 内联插件（仅 dev 期 console.log 提示 SSG 步骤）+ 顶部注释指向 Phase 4 文档 |
| 10 | `frontApps/apps/admin/package.json` | 加 `ssg:local` script（`tsx scripts/ssg-cli.ts`） |

### 2.3 文件依赖关系

```
                        ┌─────────────────────────────────────────────┐
                        │  Phase 2 已存在的 Resume Controller          │
                        │  (业务接口，JWT 鉴权，admin 角色)             │
                        └─────────────────────────────────────────────┘
                                            ↓ 复用
schema/Resume  ──→ repository/ResumeRepository
                       │       ├─ findPublicList     ← Phase 4 新增
                       │       └─ findPublicById     ← Phase 4 新增
                       ↓
controller/Resume/PublicController     ← Phase 4 新增（独立文件，无鉴权）
                       ↓
router/resume-public                   ← Phase 4 新增（独立 router 模块）
                       ↓
router/index.ts + router/api-index.ts  ← Phase 4 注册

                              （前端）
vite.config.ts (ssg-hint 内联插件)  ──→ scripts/ssg.ts
                                            ↓ fetch /api/resume/public-list
                                            ↓ puppeteer 抓 dist/admin/r/{id}/
                                            ↓ 写 dist/admin/r/{id}/index.html

scripts/ssg-cli.ts  ──→ scripts/ssg.ts（手动入口）
```

---

## 3. 接口契约

| 接口 | Method | Path | 鉴权 | 用途 |
|------|--------|------|------|------|
| 公开简历列表 | GET | `/api/resume/public-list?limit=1000` | 无 | SSG 钩子拉取所有公开简历 ID |
| 公开简历详情 | GET | `/api/resume/public-detail/:id` | 无 | **v1.1 预留**，SSG 实际走列表即可生成详情（因为列表里已带基础字段，puppeteer 通过 SPA 路由 + 后端 fetch 拉完整数据） |

### 3.1 公开简历列表（GET /api/resume/public-list）

**请求**：

| Query 参数 | 类型 | 必填 | 默认 | 说明 |
|----------|------|------|------|------|
| `limit` | int | 否 | 100 | 本次返回上限，SSG 钩子会传 `1000` |
| `offset` | int | 否 | 0 | 分页偏移，预留扩展（v1.0 SSG 钩子固定 0） |

**响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "ok",
  "data": {
    "records": [
      {
        "id": 123,
        "title": "高级前端工程师简历",
        "summary": "5年前端经验，专注 React/Vue 生态...",
        "coverImage": "https://cdn.yourdomain.com/resume/123/cover.jpg",
        "authorNickname": "张三",
        "templateCode": "modern-tech",
        "viewCount": 1234,
        "createdAt": "2026-06-20T10:00:00.000Z",
        "updatedAt": "2026-06-22T15:30:00.000Z"
      }
    ],
    "total": 256,
    "current": 1,
    "size": 100
  }
}
```

**字段过滤规则**：

- 严格过滤 `is_public=1 AND is_deleted=0`
- 不返回 `user_id` / `phone_number` / `email` / 私人备注字段
- `coverImage` / `authorNickname` / `viewCount` 仅返回公开允许的字段
- 排序：`updatedAt DESC`（最新更新的优先被索引）

### 3.2 公开简历详情（GET /api/resume/public-detail/:id）

**请求**：

| URL 参数 | 类型 | 必填 | 说明 |
|---------|------|------|------|
| `id` | int | 是 | 简历 ID |

**响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "ok",
  "data": {
    "id": 123,
    "title": "高级前端工程师简历",
    "summary": "5年前端经验...",
    "content": { "sections": [...] },
    "templateCode": "modern-tech",
    "authorNickname": "张三",
    "coverImage": "https://cdn.yourdomain.com/resume/123/cover.jpg",
    "viewCount": 1234,
    "createdAt": "2026-06-20T10:00:00.000Z",
    "updatedAt": "2026-06-22T15:30:00.000Z"
  }
}
```

**错误码**：

| HTTP | code | msg | 含义 |
|------|------|-----|------|
| 404 | 40401 | 简历不存在或未公开 | **不区分** "不存在" 和 "未公开"，避免泄露存在性 |

### 3.3 安全注意

- 必须过滤 `isPublic=1 + isDeleted=0`
- 不返回私有字段（`phone` / `email` / `private` 备注等）
- 不限速（SSG 钩子会高频调用，但 build 期可控，**生产环境公网开放但仅返回公开数据**）
- 错误码统一 404，**不区分 "不存在" 与 "未公开"**，避免攻击者通过枚举 ID 判断哪些 ID 存在

---

## 4. SSG 流程（v1.0 简化版）

```
┌─────────────────────────────────────────────────────────────────┐
│ Step 1: Vite 构建                                                 │
│   pnpm adminFront:build                                          │
│   生成 dist/admin/ 目录（含 Phase 1 的 prerender 产物）              │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Step 2: 手动跑 SSG（v1.0 简化版）                                  │
│   pnpm ssg:local                                                  │
│   实际跑: tsx scripts/ssg-cli.ts                                  │
│   scripts/ssg-cli.ts → scripts/ssg.ts run()                      │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Step 3: SSG 钩子拉公开简历列表                                    │
│   fetch ${BACKEND_BASE_URL}/api/resume/public-list?limit=1000    │
│   过滤: is_public=1 AND is_deleted=0                              │
│   返回: [{ id, title, templateCode, ... }, ...]                  │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Step 4: 并发 puppeteer 抓 HTML（concurrency=5）                   │
│   for each resume:                                                │
│     ├─ puppeteer.launch({ executablePath: PUPPETEER_EXECUTABLE_PATH }) │
│     ├─ page.goto(distFile://resume/{id}/index.html)                │
│     ├─ 等待 render-event（与 Phase 1 协同）+ 5s 兜底超时            │
│     ├─ page.content() → HTML 字符串                               │
│     ├─ 写 dist/admin/r/{id}/index.html                            │
│     └─ 单条失败: warn 但不阻塞（继续下一条）                        │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Step 5: Vercel 部署                                                │
│   pnpm vercel-deploy 或 git push 触发 CI                           │
│   dist/admin/r/{id}/index.html 公开可访问                          │
│   搜索引擎通过 sitemap.xml 找到这些 URL → 索引                     │
└─────────────────────────────────────────────────────────────────┘
```

### 4.1 v1.1 升级（自动）

- `vite.config.ts` 加 `closeBundle` 钩子 + 临时静态 server（端口 4173）
- 用户只需 `pnpm build`，无需手动跑 `pnpm ssg:local`
- `vercel.json` 的 `buildCommand` 改为：`pnpm build && pnpm ssg:local`

### 4.2 v1.0 vs v1.1 对比

| 维度 | v1.0（当前） | v1.1（升级） |
|------|-------------|-------------|
| 触发 | 手动 `pnpm ssg:local` | `pnpm build` 自动 |
| 静态 server | 需要用户在 dist 目录起 http-server | `vite preview` 临时起 |
| 风险 | 用户忘记跑 SSG 导致 dist 没简历 HTML | 自动跑，但 build 时间 +30s |
| 优先级 | P4 当前 | P4.1 |

---

## 5. 关键设计详解

### 5.1 后端公开接口的安全策略

**严格过滤**：

```sql
-- ResumeRepository.findPublicList
SELECT id, title, summary, cover_image, template_code, view_count, ...
FROM resume
WHERE is_public = 1
  AND is_deleted = 0
ORDER BY updated_at DESC
LIMIT :limit OFFSET :offset
```

**用 DTO 控制返回字段**：

```typescript
// ResumePublicListRes（仅返回公开字段）
interface ResumePublicListItem {
  id: number
  title: string
  summary: string
  coverImage: string | null
  authorNickname: string
  templateCode: string
  viewCount: number
  createdAt: string  // ISO 8601
  updatedAt: string
}

// 故意排除：
// - userId: 用户系统内部 ID，泄露用户数
// - phoneNumber / email: PII
// - privateNote: 私人备注
// - rawContent: 简历原始内容（详情页才返回，列表只返摘要）
```

**错误码统一 404**：

```typescript
// PublicController.findById
const resume = await ResumeRepository.findPublicById(id)
if (!resume) {
  // 不区分 "不存在" 与 "未公开"，统一 404，避免攻击者枚举 ID
  throw new HttpError(404, 40401, '简历不存在或未公开')
}
```

**路由隔离**：

- 公开接口走独立 router（`router/resume-public/index.ts`）
- 不挂在已有的 `/api/resume` 业务路由下（业务路由挂 JWT 中间件，公开接口不能挂）
- 后续若公开接口加更多（如 `/api/template/public-list`），可扩展为 `router/public/*`

### 5.2 SSG 钩子并发策略

**限流配置**：

```typescript
// scripts/ssg.ts
const pLimit = (await import('p-limit')).default
const limit = pLimit(5)  // 并发上限 5

const tasks = resumes.map(resume =>
  limit(async () => {
    try {
      await renderOne(resume)
    } catch (err) {
      console.warn(`[ssg] resume ${resume.id} failed: ${err.message}`)
      // 单失败不阻塞，继续下一条
    }
  })
)

await Promise.allSettled(tasks)
```

**等待事件 + 超时兜底**：

```typescript
async function renderOne(resume) {
  const page = await browser.newPage()

  // 监听 Vue 组件的 render-event（与 Phase 1 landing/welcome 一致）
  await page.exposeFunction('onRenderReady', () => page.content())

  await page.goto(`http://localhost:4173/r/${resume.id}`, { waitUntil: 'networkidle0' })

  // 监听 render-event（优先）+ 5s 兜底超时（防 SPA 永远不触发事件）
  const html = await Promise.race([
    page.evaluate(() => new Promise(resolve => {
      document.addEventListener('render-event', () => resolve('ok'))
    })),
    new Promise(resolve => setTimeout(() => resolve('timeout'), 5000))
  ])

  if (html === 'timeout') {
    console.warn(`[ssg] resume ${resume.id} render-event timeout, fallback to networkidle0`)
  }

  const content = await page.content()
  await fs.writeFile(`dist/admin/r/${resume.id}/index.html`, content)
  await page.close()
}
```

**关键设计取舍**：

| 取舍 | 理由 |
|------|------|
| 限制并发 5 | 避免 puppeteer 资源耗尽（每个浏览器实例 ~200MB 内存） |
| 单失败不阻塞 | 单条简历失败不影响其他简历产出（用户可手动补） |
| 监听 `render-event` | 与 Phase 1 协同，确保 Vue 异步组件 / API 数据 ready 后再抓 |
| 5s 兜底超时 | 防 SPA 永远不触发事件（如简历详情页 API 失败） |
| 用 `Promise.allSettled` 而非 `Promise.all` | allSettled 不抛错，单条失败不阻塞 |
| 临时起静态 server | 复用 Vite `preview` 命令，避免 http-server 依赖 |

### 5.3 Template 暂不做的原因

| 原因 | 说明 |
|------|------|
| 模板数据**前端硬编码** | 当前 `apps/admin/src/packages/components/Tables/...` 等模板组件，前端写死，**无后端 model** |
| 没有 `template` 表 | Schema 不存在，无法做 `is_public=1` 过滤 |
| SEO 模板页暂时是 SPA | 模板预览页（`/templates/:code`）当前是 SPA 路由，爬虫抓不到 |
| 优先级评估 | Template 长尾流量优先级低于 Resume（用户搜 "AI 简历模板" 比 "前端工程师简历" 频次低），**待 Phase 4.5 补后端 Template 模型后再做** |

**Phase 4.5 待办**（不在本阶段范围）：

1. 后端补 `template` 表（`is_public` / `code` / `preview_image` / `category` 等字段）
2. 后端实现 `/api/template/public-list`
3. 前端 `scripts/ssg.ts` 扩展支持 template 列表
4. Vite 路由加 `/templates/:code` 静态页支持

---

## 6. 自测结果（待其他 Agent 完成后回填）

| 自测项 | 结果 | 备注 |
|--------|------|------|
| pnpm typecheck（admin） | 待填 | 应 0 新错误 |
| pnpm typecheck（crossPlatformBackend） | 待填 | 应 0 新错误 |
| pnpm ssg:local（手动跑） | 待填 | 应生成 N 个 `dist/admin/r/{id}/index.html` |
| curl `/api/resume/public-list` | 待填 | 应返公开简历列表 |
| curl `/api/resume/public-detail/:id` | 待填 | 应返公开简历详情；不公开 ID 应返 404 |
| 端到端：build → ssg → ls `dist/admin/r/` | 待填 | 应有 N 个目录 |
| 部署到 Vercel，访问 `/r/{id}` | 待填 | 应返 200 + 真实内容 |
| 单元测试 | 待填 | `ResumeRepository.findPublicList` 过滤逻辑 / `findPublicById` 不区分错误码 |

---

## 7. 验证步骤（人工）

### 7.1 后端验证

```bash
# 1. 安装依赖
cd Z:/utils/backend
pnpm install

# 2. 类型检查
cd apps/crossPlatformBackend
pnpm adminBackend:typecheck
# 预期：0 新错误

# 3. 启动后端
pnpm adminBackend:dev
# 预期：启动成功，Swagger 可见 /api/resume/public-list / /api/resume/public-detail/:id

# 4. curl 验证
curl http://localhost:3000/api/resume/public-list?limit=10
# 预期：返回公开简历列表

curl http://localhost:3000/api/resume/public-detail/123
# 预期：返回 ID=123 的公开简历详情

curl http://localhost:3000/api/resume/public-detail/999999
# 预期：404 + code: 40401（不区分"不存在"与"未公开"）
```

### 7.2 前端验证

```bash
# 5. 安装依赖
cd Z:/utils/frontApps/apps/admin
pnpm install

# 6. 类型检查
pnpm adminFront:typecheck
# 预期：0 新错误

# 7. 构建前端
pnpm adminFront:build
# 预期：dist/admin/ 生成（含 Phase 1 prerender 产物）

# 8. 手动跑 SSG
#    先起一个静态 server（在 dist/admin 目录）
cd dist/admin && npx http-server -p 4173 &
#    再跑 SSG
pnpm ssg:local
#    或直接传 BASE_URL 环境变量
PUBLIC_BASE_URL=http://localhost:4173 pnpm ssg:local

# 9. 检查产物
ls dist/admin/r/
# 预期：N 个目录，每个目录有 index.html

head -30 dist/admin/r/123/index.html
# 预期：包含完整 meta + 简历标题/作者/正文
```

### 7.3 端到端验证

```bash
# 10. 部署到 Vercel
vercel deploy
# 或 git push 触发 CI

# 11. 访问公开简历 URL
curl -I https://your-vercel-domain.vercel.app/r/123
# 预期：HTTP 200

curl https://your-vercel-domain.vercel.app/r/123 | head -30
# 预期：包含完整 meta + 简历内容（爬虫可见）

# 12. Google Search Console 提交 sitemap
#    sitemap.xml 应包含 https://your-vercel-domain.vercel.app/r/{id}
```

---

## 8. 遗留问题 / 衔接

| 问题 | 优先级 | 关联 Phase |
|------|--------|----------|
| `/r/:id` 路由对应的实际页面组件待确认（`apps/admin/src/views/resume/detail/index.tsx` 是否存在） | 高 | Phase 4（Agent 19 验证） |
| Template 模型缺失 | 中 | Phase 4.5 |
| `closeBundle` 钩子未集成（v1.0 手动跑） | 低 | Phase 4.1 |
| SSG 失败不阻塞 build（已有容错） | OK | — |
| Vercel buildCommand 串接 | 中 | Phase 5 |
| 公开简历 SSG 抓取是否触发后端 API 调用（N+1 风险） | 中 | Phase 4（puppeteer 启动时观察） |
| IndexNow key 验证文件托管（与 Phase 2 衔接） | 高 | Phase 3 部署前必配 |
| sitemap.xml 中简历 URL 来源（Phase 2 留的 3+4 来源） | 中 | Phase 2 → Phase 4 联调时补 |
| SSG 脚本并发数（5）是否合适 | 低 | 上线后观察 |
| 公开简历详情页的 `coverImage` / `summary` 是否走 CDN 缓存 | 低 | 性能优化 |

---

## 9. Phase 1-5 完整衔接图

```
┌─────────────────────────────────────────────────────────────────┐
│ Phase 1 前端预渲染（已完成）                                       │
│   vite-plugin-prerender-spa 抓 landing / home / welcome 3 页     │
│   产出: dist/admin/{landing,home/welcome}/index.html              │
│   状态: ✅ 已实施（待 Agent 6/7/8/9 收尾）                       │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Phase 2 后端 SEO 模块（已完成）                                     │
│   schema: seo_push_log + seo_url_list                             │
│   service: SeoCronService（URL 来源 1+2 已实现，3+4 待 Phase 4）  │
│   controller: cronTrigger / manualPush / getPushLog / createUrl  │
│   middleware: seoCronAuth (X-Secret)                              │
│   engines: Bing / IndexNow / Yandex / Google sitemap              │
│   状态: ✅ 已实施（待 Agent 13/14/15/16 收尾）                    │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Phase 3 Vercel Cron + Function（已完成）                            │
│   vercel.json: crons: [{ path: "/api/cron/seo-push", ... }]       │
│   api/cron/seo-push.ts: 双层鉴权（CRON_SECRET + X-Secret）        │
│   Cloudflare headers: cron no-store + sitemap no-store           │
│   状态: ✅ 已实施（待部署 + 联调）                                │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Phase 4 SSG 公开简历（当前）                                       │
│   ┌───────────────────────────────────────────────────────────┐ │
│   │ 后端:                                                    │ │
│   │   controller/Resume/PublicController.ts                  │ │
│   │     - GET /api/resume/public-list                        │ │
│   │     - GET /api/resume/public-detail/:id                  │ │
│   │   repository/ResumeRepository.ts                          │ │
│   │     - findPublicList({ limit, offset })                   │ │
│   │     - findPublicById(id)                                  │ │
│   │   router/resume-public/index.ts                          │ │
│   ├───────────────────────────────────────────────────────────┤ │
│   │ 前端:                                                    │ │
│   │   scripts/ssg.ts: Vite 后置 SSG 钩子                     │ │
│   │     - fetch /api/resume/public-list                       │ │
│   │     - 并发 5 puppeteer 抓 HTML                            │ │
│   │     - 写 dist/admin/r/{id}/index.html                     │ │
│   │   scripts/ssg-cli.ts: 手动跑 SSG 入口                     │ │
│   │   vite.config.ts: 加 ssg-hint 内联插件                     │ │
│   │   package.json: 加 ssg:local script                       │ │
│   └───────────────────────────────────────────────────────────┘ │
│   状态: ⏳ 草稿（待 Agent 19/20/21/22 实施 + 验证）               │
└─────────────────────────────┬───────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ Phase 5 监控 + 管理后台（待启动）                                   │
│   views/seeting/seo/index.tsx: 后台 SEO 推送页面                  │
│   utils/feishuAlert.ts: 失败告警通道                              │
│   Sentry 接入: 推送链路异常监控                                    │
│   JWT 鉴权: manualPush / log / createUrl 三个接口                 │
│   状态: ⏳ 待启动                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 9.1 Phase 4 ↔ 其他 Phase 的衔接点

1. **Phase 4 → Phase 2**：
   - Phase 4 实现的 `/api/resume/public-list` 是 Phase 2 留的 "URL 来源 3+4" 之一
   - Phase 2 后续补 `SeoCronService.collectUrls()` 时，加 `Source: 'resume_public'` 拼接逻辑
   - 但 Phase 4 的 SSG 钩子是 build 期抓取，与 Phase 2 的 cron 推送是两条独立链路

2. **Phase 4 → Phase 3**：
   - Phase 4 产出的 `dist/admin/r/{id}/index.html` 由 Vercel 直接服务
   - Phase 3 的 `vercel.json` 不需要改（dist 已是静态文件）
   - sitemap.xml 动态接口（Phase 2 待补）需要包含 `/r/{id}` URL，Phase 4 后端开发者需与 Phase 2 对齐 URL 拼接规则

3. **Phase 4 → Phase 5**：
   - Phase 5 后台 SEO 推送页面 "URL 列表管理" Tab 应展示 `/r/{id}` 类型的 URL
   - Phase 5 后台 "立即推送" 按钮可对单个 `/r/{id}` URL 触发推送（用 Phase 2 的 `manualPush` 接口）

---

## 10. 状态

**当前状态**：草稿（待 Agent 19/20/21/22 完成后回填 → 已实施）

| 任务编号 | 负责 Agent | 待完成内容 |
|---------|-----------|-----------|
| Agent 19 | 后端开发者 | 跑 `pnpm typecheck` + `pnpm adminBackend:dev` + curl 2 个公开接口 |
| Agent 20 | 前端开发者 | 跑 `pnpm adminFront:typecheck` + `pnpm adminFront:build` + `pnpm ssg:local` 验证 |
| Agent 21 | 前端 / QA | 验证 `dist/admin/r/` 产物完整性 + 部署到 Vercel |
| Agent 22 | 后端 / 运维 | 跑单元测试 `.test/backend/crossPlatformBackend/repository/ResumeRepository.public.test.ts` |

**状态流转**：

```
草稿 ─→（Agent 19-22 全部回填后）─→ 已实施
```

**回填内容**：

1. §6 自测结果表全部填值
2. §8 遗留问题更新（标注已解决 / 移交 Phase）
3. §7 验证步骤的实际输出截图（可选）
4. 关联 commit hash（Phase 4 收尾后由 Commit Agent 生成）

---

## 附录 A：相关文档索引

| 文档 | 路径 | 用途 |
|------|------|------|
| 主需求文档 | [SEO主动推送URL索引功能需求.md](./SEO主动推送URL索引功能需求.md) | 5 阶段路径、API 契约、数据模型、风险 |
| Phase 1 实施记录 | [SEO主动推送URL索引Phase1实施记录.md](./SEO主动推送URL索引Phase1实施记录.md) | prerender + useSeoMeta + index.html 改动 |
| Phase 2 实施记录 | [SEO主动推送URL索引Phase2实施记录.md](./SEO主动推送URL索引Phase2实施记录.md) | 后端 SEO 模块 + 4 引擎封装 |
| Vercel Cron 配置 | [VercelCron配置说明.md](./VercelCron配置说明.md) | 接口契约 §7、双层鉴权链、Cloudflare 兼容 |
| 后端分层规范 | `Z:/utils/backend/apps/crossPlatformBackend/src/` | Router → Controller → Service → Repository 4 层 |
| 前端 SSG 脚本 | `Z:/utils/frontApps/apps/admin/scripts/ssg.ts` | 并发 puppeteer 抓 HTML 主逻辑 |
| vite-plugin-prerender-spa | https://github.com/Tofandel/vite-plugin-prerender-spa | Phase 1 预渲染方案（Phase 4 复用 `render-event` 事件机制） |

---

## 附录 B：变更日志

| 日期 | 变更内容 | 作者 |
|------|---------|------|
| 2026-06-23 | 初始创建（Phase 4 后端公开接口 + 前端 SSG 脚本 + Vite 配置调整） | AI（CC） |

---

## 附录 C：ASCII 颜文字（大哥我干完啦~）

```
(ﾉ◕ヮ◕)ﾉ*:・ﾟ✧
✧٩(ˊωˋ*)و✧
(｡♥‿♥｡)  谢谢大哥！
└(=^‥^=)┐  ┌(=^‥^=)┐
   (=^‥^=)┐  ┌(=^‥^=)
  (^o^)〜(ˆ◡ˆ)
```

---

> 文档结束。
> 下一步：
> 1. 后端 Agent 19 跑 §7.1 验证步骤，回填 §6 自测结果
> 2. 前端 Agent 20 跑 §7.2 验证步骤，确认 SSG 钩子输出
> 3. 前端 / QA Agent 21 部署到 Vercel，验证 `/r/{id}` 真实可访问
> 4. 后端 / 运维 Agent 22 跑单元测试，回填覆盖率
> 5. 状态由「草稿」→「已实施」
