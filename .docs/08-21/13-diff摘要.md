# 13-diff 摘要（Resume + Share P1 交付包）

> 工作区：`Z:\frontAndBehind`
> 文档路径：`.docs/08-21/13-diff摘要.md`
> 范围：本轮（Resume-Share-P1 交付包）+ 累计（含上一轮已落地未提交）

---

## 1. 总览

| 维度 | 数值 |
|------|------|
| 本轮新增文件 | 21 个 |
| 本轮修改文件 | 4 个 |
| 累计未提交变更 | 104 个（含 12 个 .docs 与上一轮 8 个后端改动） |
| 累计 diff 行数 | +642 / -1881（git diff --stat HEAD） |
| 阻塞项 | 0 |
| 警告项 | 5（汇入 15-标黄清单） |

---

## 2. P0 业务线（硬墙相关）

| ENG | 文件 | 风险等级 |
|-----|------|----------|
| ENG-001 (上轮) | resume.isPublic 字段、migration、PublicController | 已落地，本轮未改动 |
| ENG-002 (上轮) | share.urlHash + 去重 | 已落地，本轮未改动 |
| ENG-003 (上轮) | TmdbService 重试 | 已落地，本轮未改动 |

---

## 3. P1 业务线（本轮新增）

### 3.1 后端新增（17 个文件）

| ENG | 文件 | 行数（估算）| 说明 |
|-----|------|-------------|------|
| ENG-101 | `schema/resume/ResumeTemplate.ts` | 75 | 简历模板 schema |
| ENG-101 | `repository/ResumeTemplateRepository.ts` | 30 | 模板数据访问 |
| ENG-101 | `service/ResumeTemplateService/index.ts` | 90 | 模板业务 |
| ENG-101 | `controller/Resume/ResumeTemplateController.ts` | 155 | 模板 HTTP 接口 |
| ENG-101 | `router/resume-template.ts` | 12 | 路由注册 |
| ENG-101 | `migrations/2026-08-21-002-resume-template.ts` | 60 | 建表 |
| ENG-102 | `schema/resume/ResumeVersion.ts` | 80 | 版本快照 schema |
| ENG-102 | `repository/ResumeVersionRepository.ts` | 35 | 版本数据访问 |
| ENG-102 | `service/ResumeVersionService/index.ts` | 90 | 版本业务 |
| ENG-102 | `controller/Resume/ResumeVersionController.ts` | 80 | 版本 HTTP |
| ENG-102 | `router/resume-version.ts` | 12 | 路由 |
| ENG-102 | `migrations/2026-08-21-003-resume-version.ts` | 55 | 建表 |
| ENG-103 | `schema/resume/ResumeAttachment.ts` | 80 | 附件 schema |
| ENG-103 | `repository/ResumeAttachmentRepository.ts` | 20 | 附件数据访问 |
| ENG-103 | `service/ResumeAttachmentService/index.ts` | 70 | 附件业务 |
| ENG-103 | `controller/Resume/ResumeAttachmentController.ts` | 145 | 附件 HTTP |
| ENG-103 | `router/resume-attachment.ts` | 12 | 路由 |
| ENG-103 | `migrations/2026-08-21-004-resume-attachment.ts` | 45 | 建表 |
| ENG-104 | `service/ai/AiSummaryProvider.ts` | 30 | Provider 接口 |
| ENG-104 | `service/ai/MockAiSummaryProvider.ts` | 70 | Mock 实现 |
| ENG-104 | `service/ai/index.ts` | 35 | Provider 工厂 |
| ENG-104 | `controller/Resume/ResumeAiController.ts` | 50 | AI HTTP |
| ENG-104 | `router/resume-ai.ts` | 12 | 路由 |
| ENG-201 | `service/Cron/schedulerService.ts` | 175 | 调度器实装 |
| ENG-202 | `middleware/rateLimit/shareCreateRateLimit.ts` | 90 | 用户级限流 |

### 3.2 后端修改（4 个文件）

| 文件 | 修改点 | 行数变化 |
|------|--------|----------|
| `service/Cron/index.ts` | 替换占位实现，委托给 schedulerService | +30 / -45 |
| `controller/Share/ShareController.ts` | 加 shareCreateRateLimit + publicByHash | +90 / -5 |
| `router/api-index.ts` | 注册 4 个新路由 | +6 |
| `schema/index.ts` | 注册 3 个新 schema | +6 |

### 3.3 前端新增（3 个文件）

| ENG | 文件 | 说明 |
|-----|------|------|
| ENG-203 | `router/share-public.ts` | 公开路由定义 |
| ENG-203 | `views/share-public/index.vue` | 公开页组件 |
| ENG-203 | `views/share-public/index.scss` | 公开页样式 |

### 3.4 前端修改（1 个文件）

| 文件 | 修改点 |
|------|--------|
| `frontApps/apps/admin/src/router/index.ts` | 注入 sharePublicRoutes（addRoute） |

---

## 4. 数据库 migration 摘要

| 文件 | 操作 | 影响 |
|------|------|------|
| `2026-08-21-001-resume-isPublic.ts` | 加列（已落地） | resume +1 列 |
| `2026-08-21-002-resume-template.ts` | 建表 | 新表 |
| `2026-08-21-003-resume-version.ts` | 建表 | 新表 |
| `2026-08-21-004-resume-attachment.ts` | 建表 | 新表 |

无 drop/truncate/删列 → 不命中硬墙 4。

---

## 5. 接口契约新增（11 个）

| Path | Method | 鉴权 |
|------|--------|------|
| /resume-template/list | GET | jwtMust |
| /resume-template/detail/:id | GET | jwtMust |
| /resume-template/create | POST | jwtMust + resumeTemplate:create |
| /resume-template/update/:id | PUT | jwtMust + resumeTemplate:update |
| /resume-template/delete/:id | DELETE | jwtMust + resumeTemplate:delete |
| /resume-version/list | GET | jwtMust |
| /resume-version/rollback/:versionId | POST | jwtMust |
| /resume-attachment/upload | POST | jwtMust |
| /resume-attachment/list | GET | jwtMust |
| /resume-attachment/delete/:id | DELETE | jwtMust |
| /resume-ai/summary/:id | POST | jwtMust |
| /share/public/by-hash/:urlHash | GET | 公开（无鉴权） |

---

## 6. 标黄项（汇入 15-标黄清单）

| 项 | 等级 |
|----|------|
| AI 摘要为 Mock，生产需替换 | P2 |
| 网盘爬取仅骨架（受硬墙 1 限制） | P1 |
| Share 公开页 UI 极简（无评论/点赞） | P2 |
| ResumeVersion 上限 10 在 Service 层裁剪 | P2 |
| 限流内存存储，重启丢失 | P2 |