# SEO 主动推送 URL 索引 - 未完成项登记

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：进行中
> 用途：跨 Phase 跟踪所有未完成/未验证/待优化的项
> 关联文档：Phase 1-4 实施记录 + 需求文档 + VercelCron 配置说明

---

## 0. 总览

| 阶段 | 已完成 | 进行中 | 未开始 |
|------|--------|--------|--------|
| **Phase 1** 预渲染 + SEO meta | 5/6 | 1 | 0 |
| **Phase 2** 后端 SEO 模块 | 7/7 | 0 | 0 |
| **Phase 3** Vercel Cron + Function | 3/3 | 0 | 0 |
| **Phase 4** SSG 公开简历/模板 | 5/6 | 1 | 0 |
| **Phase 5** 管理后台 + 鉴权 + 监控 | 0/3 | 0 | 3 |
| **横切：单元测试** | 1/5 | 0 | 4 |
| **横切：端到端联调** | 0/5 | 0 | 5 |

---

## 1. Phase 1 遗留（1 项）

| 优先级 | 任务 | 详情 | 关联 TODO |
|--------|------|------|----------|
| 🟢 低 | 修 1 个 SSR/SSG 测试用例失败 | `useSeoMeta.test.ts` 中"document.head 不可用时 noop"用例，jsdom 23 + `Object.defineProperty` 兼容性 bug；建议改测试用例为 `vi.spyOn(document, 'head', 'get').mockReturnValue(null)` | useSeoMeta 单元测试 16/17 |

---

## 2. Phase 2 遗留（0 项，1 项横切到 §6）

代码全部完成，typecheck 0 错误。剩余工作**全部在单元测试**（见 §6）。

| 优先级 | 任务 | 详情 | 关联 TODO |
|--------|------|------|----------|
| 🟡 中 | 写 4 个单元测试文件 | 见 §6 单元测试 | §6 |
| 🟢 低 | 配 8 个后端环境变量 | 见 Phase 2 实施记录 §5（SEO_PUSH_SECRET/SITE_BASE_URL/BING_WEBMASTER_API_KEY/INDEXNOW_KEY/INDEXNOW_KEY_LOCATION/YANDEX_*） | 部署前必做 |
| 🟡 中 | 创建 `seo_push_log` / `seo_url_list` 数据库表 | `crossPlatformBackend` Schema 已配 `sync=false`，**不会自动建表**；需在 MySQL 手动执行 Phase 2 实施记录 §7 的 CREATE TABLE | 部署前必做 |

---

## 3. Phase 3 遗留（0 项，1 项横切到 §6）

代码全部完成（Vercel Function + vercel.json + 文档）。剩余**端到端验证**（见 §7）。

| 优先级 | 任务 | 详情 | 关联 TODO |
|--------|------|------|----------|
| 🟡 中 | 配 Vercel 3 个环境变量 | CRON_SECRET / BACKEND_BASE_URL / SEO_PUSH_SECRET（Vercel Project Settings → Environment Variables） | §7 |
| 🟡 中 | 部署到 Vercel 验证 cron 触发 | Vercel Dashboard 看 cron history 实际触发 + 鉴权链 | §7 |
| 🟢 低 | 验证 Cloudflare 缓存策略生效 | sitemap/Cron URL 不被 CF 缓存 | §7 |

---

## 4. Phase 4 遗留（1 项横切到 §6，1 项业务阻塞）

### 4.1 已完成

- ✅ 后端 PublicController + Repository + DTO + Router
- ✅ 前端 ssg.ts + ssg-cli.ts + package.json scripts
- ✅ vite.config.ts 集成（admin-ssg-hint + 头部注释）
- ✅ 实施记录文档（10 章节齐全）
- ✅ B 方案安全降级：env 守卫 + 503 + 安全 README

### 4.2 遗留

| 优先级 | 任务 | 详情 | 关联 TODO |
|--------|------|------|----------|
| 🟡 中 | **业务阻塞**：resume schema 加 isPublic 字段 | 当前无 isPublic 字段，即使开 `RESUME_PUBLIC_V2_ENABLED=true` 也会泄露所有未删除简历；待业务方迁移后改 Repository + 启用开关 | PUBLIC_API_README.md §0.2 |
| 🟡 中 | 写 4 个测试文件 | **横切到 §6** | §6 |
| 🟡 中 | v1.1 集成 closeBundle 钩子 | 当前 v1.0 是手动 `pnpm ssg:local`；v1.1 自动在 build 完成后跑（需要临时 http server） | Phase 4 实施记录 §4 |
| 🟢 低 | Template 后端模型 + SSG（Phase 4.5） | 后端**完全没有** Template 模型，Glob 0 结果；待业务方加 Template 模型后再做模板详情页 SSG | Phase 4 实施记录 §5.3 |
| 🟢 低 | 公开数据接口加 .env 开关验证 | 当前 `.env.example` 已加 `RESUME_PUBLIC_V2_ENABLED=false`，需在部署时确认 | PUBLIC_API_README.md §0.3 |
| 🟡 中 | 跑通 pnpm ssg:local 端到端 | 需要：1) 后端启动 + 配 RESUME_PUBLIC_V2_ENABLED=true；2) 后端有公开简历；3) puppeteer 跑通 | §7 端到端 |

---

## 5. Phase 5 未开始（3 项）

### 5.1 计划范围

| 优先级 | 任务 | 详情 | 预计工作量 |
|--------|------|------|----------|
| 🔴 高 | **后端 JWT 鉴权补全** | `manualPush` / `getPushLogList` / `createUrl` / `createUrl` / `url-list` 5 个接口加 `@middlewares([jwtMust, permissionMust('seo:*')])`；保留 `cronTrigger` 仍用 `seoCronAuth` | 0.5 天 |
| 🔴 高 | **管理后台"立即推送"页面** | `views/seeting/seo/index.tsx` + `index.scss`；用 useSearchTable + 4 引擎按钮 + 推送日志表格；从 `@pkg/ui` 导入 Button/Table/Modal | 1-2 天 |
| 🟡 中 | **飞书 webhook 告警** | Service 失败时调飞书；3 次连续失败触发告警；环境变量 `FEISHU_WEBHOOK_URL` | 0.5 天 |
| 🟡 中 | **Sentry 集成** | 后端异常打点；环境变量 `SENTRY_DSN` | 0.5 天 |
| 🟢 低 | **Phase 5 实施记录文档** | 按 docs-convention 模板 | 0.2 天 |

### 5.2 关键技术点

- 用 `views/seeting/seo/index.tsx`（按 AGENTS.md 组件文件夹规范）
- 用 `useSearchTable`（按 use-search-table-modal skill）
- 组件从 `@pkg/ui` 导入（**禁止**深路径）
- 零行内样式（CSS 变量 `--ice-color-*`）
- 提交格式 `feat(seo,backend): 接入管理后台立即推送`

---

## 6. 单元测试未写（4 个文件）

按 AGENTS.md §10.1 测试规范，测试文件统一放 `.test/backend/crossPlatformBackend/` 下。

### 6.1 缺失文件清单

| # | 路径 | 计划用例数 | 状态 |
|---|------|----------|------|
| 1 | `.test/backend/crossPlatformBackend/service/SeoCronService.test.ts` | 18 | ❌ 未写（用户中断） |
| 2 | `.test/backend/crossPlatformBackend/repository/SeoRepository.test.ts` | 15 | ❌ 未写（用户中断） |
| 3 | `.test/backend/crossPlatformBackend/utils/seo/engines.test.ts` | 24 | ❌ 未写（用户中断） |
| 4 | `.test/backend/crossPlatformBackend/controller/SeoController.test.ts` | 22 | ❌ 未写（用户中断） |

### 6.2 已完成

| # | 路径 | 通过数 | 状态 |
|---|------|--------|------|
| 1 | `.test/frontApps/unit/composables/useSeoMeta.test.ts` | 16/17 | ✅ 1 个失败（jsdom 兼容） |

### 6.3 实施要点

- 工具：vitest + @vue/test-utils
- 风格：中文 `describe` / `it`，覆盖率 ≥ 80%
- Mock：`vi.fn()` / `vi.mock()`（不引入 jest）
- 隔离：`beforeEach` / `afterEach` reset mocks + env
- 跑：`pnpm vitest run <path>`

---

## 7. 端到端联调（5 项未做）

按用户指定的 **B → C → A** 顺序中的 C 阶段，**未实际做**（需要用户操作 Vercel + 实际部署）。

### 7.1 待办清单

| # | 任务 | 涉及配置 | 验证方式 |
|---|------|---------|---------|
| 1 | 配 Vercel 3 个环境变量 | CRON_SECRET / BACKEND_BASE_URL / SEO_PUSH_SECRET | Vercel Dashboard |
| 2 | 部署 admin 到 Vercel | `pnpm adminFront:build` → vercel deploy | Vercel Dashboard |
| 3 | 配后端 8 个环境变量 | SEO_PUSH_SECRET / SITE_BASE_URL / BING_WEBMASTER_API_KEY / INDEXNOW_KEY / INDEXNOW_KEY_LOCATION / YANDEX_* | `backend/.env` |
| 4 | MySQL 建表（seo_push_log + seo_url_list） | 跑 Phase 2 实施记录 §7 的 SQL | `SHOW TABLES` |
| 5 | curl 测 cron-trigger 端到端 | `curl -H "X-Secret: ..." /api/seo/cron-trigger?type=all` | 看 200 + 4 引擎结果 |
| 6 | 跑 pnpm ssg:local | 先配 RESUME_PUBLIC_V2_ENABLED=true | 看 dist/r/{id}/index.html 生成 |
| 7 | Vercel Dashboard 看 cron history | 等 02:00 UTC 自动触发 | cron 实际触发 + 鉴权链通 |

### 7.2 风险提示

- **百度跳过**：域名不备案，**不推百度**
- **IndexNow Key 验证文件**：必须 Cloudflare 放行 GET
- **Vercel Hobby Cron 限制**：每天 1 个 cron，每 60 秒 1 次
- **puppeteer 冷启动**：SSG 首次跑可能 30s+

---

## 8. 跨 Phase 待跟进

| 优先级 | 任务 | 详情 |
|--------|------|------|
| 🟡 中 | `seo_url_list` 实际填充 | 当前表是空的；需要决定谁负责填充（业务方？自动从装饰页/公开简历同步？） |
| 🟢 低 | `index.html` author 字段统一 | `bilibili-niang`（来自 README.md GitHub 用户），不是正式团队名；如要替换需业务方确认 |
| 🟢 低 | TSX 用法错误（存量） | `views/userAnalysize/userProfile/index.tsx` 和 `welcome/index.tsx` 有 TS 错误（Card 组件 title prop 缺失），与本次 SEO 无关但阻塞 typecheck 0 错误 |
| 🟢 低 | Vercel headers 路径精细化 | 当前 `headers` 是粗粒度，发布后按真实访问数据细化 |
| 🟢 低 | 飞书告警 vs 邮件告警 vs Sentry 选型 | Phase 5 时再确认 |
| 🟢 低 | sitemap.xml `lastmod` 准确性 | 当前用 build 日期，所有 URL 共用一个；理想是每个 URL 真实 lastmod（需数据源） |

---

## 9. 立即可做的事（不需要等用户）

- 🟢 修 1 个 useSeoMeta SSR 用例（0.2h）
- 🟢 写 4 个后端单元测试文件（约 2h，可并行 4 Agent）
- 🟢 MySQL 跑 SQL 建表（如果业务方允许）
- 🟢 配后端 `.env`（如果业务方给值）

---

## 10. 必须用户决策才能推进的事

- 🔴 Vercel 部署账号 + 域名是否已绑定
- 🔴 搜索引擎 API Key 申请（Bing / IndexNow / Yandex）
- 🔴 resume.isPublic 字段是否允许迁移
- 🔴 是否备案（决定能否推百度）
- 🔴 Phase 5 UI 选哪个目录（建议 `views/seeting/seo/`）

---

## 11. 风险登记（P0/P1 优先处理）

| 等级 | 风险 | 应对 |
|------|------|------|
| 🔴 P0 | Phase 4 B 方案：resume 无 isPublic 字段，打开 env 会泄露所有私密简历 | 公开 README 写死警告 + 默认 `RESUME_PUBLIC_V2_ENABLED=false` |
| 🔴 P0 | Vercel Function timeout 55s：Hobby 计划限制 10s | Phase 5 升级 Pro 或改 Edge Runtime |
| 🟡 P1 | Vercel Cron 每天 1 个：Hobby 限制 | 全量定时 + 手动触发补全 |
| 🟡 P1 | Cloudflare 缓存 cron 触发 URL | URL 加 `?ts=<动态>`（Vercel Cron 实际不支持模板，固定 `?type=all` 即可） |
| 🟡 P1 | IndexNow Key 验证文件必须可访问 | Cloudflare 放行 GET |
| 🟡 P1 | 百度跳过（不备案） | 明确告知，不强行推 |
| 🟢 P2 | puppeteer 内网环境下载 Chromium | `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` + `PUPPETEER_EXECUTABLE_PATH` 指本地 Chrome |

---

## 12. 状态

- 状态字段：进行中
- 维护者：AI（CC）+ 用户
- 更新频率：每完成 1 项就更新对应行
- 关闭条件：所有 5 个 Phase + 端到端验证完成

---

## 13. 关联文档索引

- 需求文档：`.docs/06-23/SEO主动推送URL索引功能需求.md`
- 引擎 API 参考：`.docs/06-23/SEO推送引擎API规格参考.md`
- Phase 1 记录：`.docs/06-23/SEO主动推送URL索引Phase1实施记录.md`
- Phase 1 Prerender 细节：`.docs/06-23/Phase1-Prerender-实施记录.md`
- Phase 2 记录：`.docs/06-23/SEO主动推送URL索引Phase2实施记录.md`
- Phase 4 记录：`.docs/06-23/SEO主动推送URL索引Phase4实施记录.md`
- Vercel Cron 文档：`.docs/06-23/VercelCron配置说明.md`
- useSeoMeta 测试记录：`.docs/06-23/useSeoMeta单元测试跑通记录.md`
- 后端 PUBLIC_API 安全 README：`backend/apps/crossPlatformBackend/src/controller/Resume/PUBLIC_API_README.md`
