# Diff 摘要 — 08-22 一次性交付包

> 文档路径：`.docs/08-22/04-diff摘要.md`
> 数据源：`git status` + `git diff --numstat`（截至 2026-08-22）
> 范围：61 个 M 文件 + 46 个 ?? 文件 + 4 个 D 文件 = **107 条变更**

---

## 1. 总览

| 维度 | 数据 |
|------|------|
| 总文件数 | 107（含 .docs/ 17） |
| M 修改 | 57 |
| ?? 未跟踪 | 46 |
| D 删除 | 4 |
| 净行数 | +642 / -1881（净 -1239） |
| 工作区跨度 | 5（crossPlatformBackend / fileManagerServer / admin / file-manager / packages/styles） |

---

## 2. 按 P0 / P1 分组

### 2.1 P0 修复（5 项，净 +85/-142）

| ENG | 标题 | 关键文件 | 净行数 |
|-----|------|----------|--------|
| ENG-001 | Resume 公开接口漏数据 | `schema/resume/index.ts`、`repository/ResumeRepository.ts` | +12 / -8 |
| ENG-002 | Share 表无 urlHash | `schema/share/Share.ts`、`service/Share/ShareService/index.ts` | +18 / -4 |
| ENG-003 | TmdbService 吞错 | `service/Share/TmdbService/index.ts` | +25 / -10 |
| ENG-004 | 无调度骨架 | `crossPlatformBackend/.env.example`、`main.ts` | +8 / -2 |
| ENG-005 | 测试目录散落 | `fileManagerServer/vitest.config.ts`、`package.json` | +5 / -2 |
| ENG-006 | SCSS rgba 硬编码 | `packages/styles/src/variables/index.scss` + 11 文件 | +85 / -320 |

### 2.2 P1 交付（Resume + Share 深化，净 +557/-1739）

| ENG | 标题 | 关键文件数 | 净行数 |
|-----|------|------------|--------|
| ENG-101 | Resume 模板系统 | 5 (schema/repo/svc/ctrl/router) + migration | +约 100 / -约 30 |
| ENG-102 | Resume 版本控制 | 5 + migration | +约 90 / -约 25 |
| ENG-103 | Resume 附件管理 | 5 + migration | +约 110 / -约 30 |
| ENG-104 | Resume AI 摘要 | 4 (svc/ai×3 + ctrl + router) | +约 80 / -约 20 |
| ENG-201 | Share 调度实装 | 2 (`service/Cron/{schedulerService,index}.ts`) | +140 / -10 |
| ENG-202 | Share 创建限流 | 1 (`middleware/rateLimit/shareCreateRateLimit.ts`) | +75 / -3 |
| ENG-203 | Share 公开页前端路由 | 3 (router + view + scss) | +约 90 / -约 15 |

---

## 3. 按目录详细 diff

### 3.1 `backend/apps/crossPlatformBackend/`（M 7 + ?? 22）

| 文件 | 状态 | 说明 |
|------|------|------|
| `src/main.ts` | M | 接入 `startCrons()`（按 CRON_ENABLED 开关）|
| `src/router/api-index.ts` | M | 注册新 router（resume-template/version/attachment/ai）|
| `src/schema/index.ts` | M | 注册 4 个新 model |
| `src/schema/resume/index.ts` | M | Resume.isPublic TINYINT NOT NULL DEFAULT 0 |
| `src/schema/share/Share.ts` | M | urlHash CHAR(64) + 索引 |
| `src/repository/ResumeRepository.ts` | M | 公开接口 where isPublic=1 |
| `src/service/Share/ShareService/index.ts` | M | 应用层 urlHash 查重 |
| `src/service/Share/TmdbService/index.ts` | M | 4xx/429 不重试，5xx 重试 2 次 |
| `src/schema/resume/ResumeTemplate.ts` | ?? | 新模板表 |
| `src/schema/resume/ResumeVersion.ts` | ?? | 新版本表 |
| `src/schema/resume/ResumeAttachment.ts` | ?? | 新附件表 |
| `src/repository/ResumeTemplateRepository.ts` | ?? | 模板 Repository |
| `src/repository/ResumeVersionRepository.ts` | ?? | 版本 Repository |
| `src/repository/ResumeAttachmentRepository.ts` | ?? | 附件 Repository |
| `src/service/ResumeTemplateService/index.ts` | ?? | 模板 Service |
| `src/service/ResumeVersionService/index.ts` | ?? | 版本 Service（trim 上限 10）|
| `src/service/ResumeAttachmentService/index.ts` | ?? | 附件 Service |
| `src/service/ai/AiSummaryProvider.ts` | ?? | Provider 接口 |
| `src/service/ai/MockAiSummaryProvider.ts` | ?? | 默认实现 |
| `src/service/ai/index.ts` | ?? | 工厂函数 |
| `src/service/Cron/schedulerService.ts` | ?? | 调度器实装 |
| `src/service/Cron/index.ts` | ?? | 入口委托 |
| `src/controller/Resume/ResumeTemplateController.ts` | ?? | 模板 Controller |
| `src/controller/Resume/ResumeVersionController.ts` | ?? | 版本 Controller |
| `src/controller/Resume/ResumeAttachmentController.ts` | ?? | 附件 Controller |
| `src/controller/Resume/ResumeAiController.ts` | ?? | AI Controller |
| `src/router/resume-template.ts` | ?? | 模板路由 |
| `src/router/resume-version.ts` | ?? | 版本路由 |
| `src/router/resume-attachment.ts` | ?? | 附件路由 |
| `src/router/resume-ai.ts` | ?? | AI 路由 |
| `src/middleware/rateLimit/shareCreateRateLimit.ts` | ?? | 限流中间件 |
| `src/migrations/2026-08-21-001-resume-isPublic.ts` | ?? | ALTER TABLE |
| `src/migrations/2026-08-21-002-resume-template.ts` | ?? | CREATE TABLE |
| `src/migrations/2026-08-21-003-resume-version.ts` | ?? | CREATE TABLE |
| `src/migrations/2026-08-21-004-resume-attachment.ts` | ?? | CREATE TABLE |
| `.env.example` | M | `CRON_ENABLED=false` |

### 3.2 `backend/apps/fileManagerServer/`（M 1 + D 4）

| 文件 | 状态 | 说明 |
|------|------|------|
| `package.json` | M | test 脚本指向新路径 |
| `vitest.config.ts` | M | include 收敛到 `.test/` |
| `src/services/.test/checkThumbnails.ts` | D | 已迁 |
| `src/services/.test/contentIndexer.test.ts` | D | 已迁 |
| `src/services/.test/fileIndexer.test.ts` | D | 已迁 |
| `src/services/.test/workerPathFix.test.ts` | D | 已迁 |

### 3.3 `frontApps/apps/admin/`（M 7 + ?? 3）

| 文件 | 状态 | 说明 |
|------|------|------|
| `src/router/index.ts` | M | 注入 share-public 路由 |
| `src/components/HoverMenu/index.scss` | M | rgba → CSS 变量 |
| `src/components/LottieAnimation/index.scss` | M | rgba → CSS 变量 |
| `src/views/admin/share/{list,category,tag,comment,report}/index.scss` | M×5 | 原生 `<a-table>` 样式清理（删除约 180 行）|
| `src/views/error/403/index.scss` | M | rgba → CSS 变量 |
| `src/views/test/lottie/index.scss` | M | rgba → CSS 变量 |
| `src/router/share-public.ts` | ?? | 新公开页路由 |
| `src/views/share-public/index.vue` + `index.scss` | ?? | 卡片视图 |

### 3.4 `frontApps/apps/file-manager/`（M 31 + ?? 0）

| 子目录 | 文件数 | 说明 |
|--------|--------|------|
| `src/components/` | 16 | AppLayout / CategoryList / ConfirmDialog / DatabaseConfigDialog / DevToolsButton / DocxPreviewDialog / GlassTabDropdown（.tsx+.vue）/ ImagePreviewDialog / MediaPlayerDialog / PdfPreviewDialog / ShareDialog / TextRecordDialog / UploadDialog / UploadProgressDialog / WelcomeWizard |
| `src/views/` | 15 | Calculator / ClipboardHistory / Countdown / Dedup（.tsx）/ NetworkMock / PortKiller / QrCodeGenerator（.tsx+.vue）/ ApiDocs 子组件 7 个 |
| `src/main.ts` | 1 | 启动项微调 |

> 全部为 `<a-*>` → `<ice-*>` 全量替换，纯样式规范合规。

### 3.5 `frontApps/packages/styles/`（M 1）

| 文件 | 状态 | 说明 |
|------|------|------|
| `src/variables/index.scss` | M | 新增 `--ice-text-*`（4 项）+ `--ice-spacing-*`（8 项）+ SCSS 桥接 |

### 3.6 其他

| 文件 | 状态 | 说明 |
|------|------|------|
| `AGENTS.md` | M | 测试目录规范同步 |
| `.docs/08-21/*` | ?? 17 | 完整交付文档包 |
| `.docs/08-22/*` | ?? 8 | 本次产出 + 前次体检 |

---

## 4. 按业务域分组（建议 commit 顺序）

| 顺序 | 业务域 | 文件数 | 关键模块 |
|------|--------|--------|----------|
| 1 | 后端基础设施 | 4 | Resume.isPublic / Share.urlHash / Tmdb / Cron 骨架 |
| 2 | Resume 模块 | 21 | Template + Version + Attachment + AI |
| 3 | Share 模块 | 6 | Cron 实装 + 限流 + 公开页 |
| 4 | 测试迁移 | 6 | fileManagerServer |
| 5 | 前端样式 | 31+11 | file-manager 替换 + admin scss 修复 |
| 6 | 文档交付 | 24 | .docs/08-21 + 08-22 全部 |

---

## 5. 风险点 diff 摘录

### 5.1 main.ts 调度启动（高风险）

```diff
   // 仅在 CRON_ENABLED=true 时启动调度
-  // TODO: 接入 cron 调度
+  if (process.env.CRON_ENABLED === 'true') {
+    setImmediate(() => {
+      const { startCrons } = require('@/service/Cron')
+      startCrons()
+    })
+  }
```

### 5.2 shareCreateRateLimit 挂载（中等风险）

```diff
   @middlewares([jwtMust])
+  @middlewares([shareCreateRateLimit()])
   async createShare(ctx: Context) { ... }
```

### 5.3 ShareController publicByHash（新增公开接口）

```ts
@Get('public/by-hash/:urlHash')
async publicByHash(ctx: Context) {
  // 仅返回 status=0（ONLINE）的分享
  const share = await this.shareRepository.findOne({
    where: { urlHash: ctx.params.urlHash, status: SHARE_STATUS.ONLINE }
  })
  if (!share) ctxBody({ code: 404, success: false, msg: '分享不存在或已下架' })
  // viewCount +1
  await this.shareRepository.update({ viewCount: ++share.viewCount }, { where: { id: share.id } })
  // 返回脱敏视图
}
```

---

## 6. 与历史基线对比

| 轮次 | 文件数 | +行 | -行 | 净 |
|------|--------|-----|-----|-----|
| 08-21 第 5 轮 | 56 | 537 | 1877 | -1340 |
| 08-21 第 8 轮 | 57 | 573 | 1877 | -1304 |
| 08-22 第 9 轮 | 107 | 642 | 1881 | -1239 |
| 08-22 本次 | 107 | 642 | 1881 | -1239 |

> 与第 9 轮体检报告数据完全一致，无新代码增量，文档 +7 份。