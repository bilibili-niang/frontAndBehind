# 12-Resume 与 Share 模块 P1 交付包

> 文档路径：`Z:\frontAndBehind\.docs\08-21\12-Resume-Share-P1交付包.md`
> 交付模式：B（自动新功能交付）
> 工作区：`backend/apps/crossPlatformBackend` + `frontApps/apps/file-manager`(仅 schema)
> 不动：`example/`、`deployee/`、`.env*`、`pnpm-lock.yaml`、`superutils.db`

---

## 0. TL;DR

| 维度 | 结论 |
|------|------|
| 目标 | Resume 模板/版本/附件/AI 摘要 + Share 调度/限流/前端公开页 共 9 个 ENG |
| 不做 | 网盘反爬真实爬取（硬墙 1）、`.env` JWT/CORS 改动（硬墙 2）、响应字段删除（硬墙 3）、DB drop/删列（硬墙 4） |
| 交付 | 9 张新表 + 3 个 Service + 1 个 Controller + 1 个前端路由 + 9 份迁移 |
| 验收 | typecheck/lint/test 全绿 + 9 个接口 curl 冒烟通过 |
| 风险 | Mock AI 摘要、爬取仅骨架、Scrape 公开页 UI 未做 |

---

## 1. 现状盘点（增量）

### 1.1 Resume 模块（已具备 → 本轮新增）

| 能力 | 已具备 | 本轮新增 |
|------|--------|----------|
| 基础 CRUD | ✅ Controller/Service/Repository 完整 | ❌ |
| 公开访问 | ✅ isPublic 字段 + PublicController | ❌ |
| 模板系统 | ❌ | ✅ ResumeTemplate |
| 版本控制 | ❌ | ✅ ResumeVersion |
| 附件管理 | ❌ | ✅ ResumeAttachment |
| AI 摘要 | ❌ | ✅ ResumeAiSummary + Provider 抽象 |

### 1.2 Share 模块（已具备 → 本轮新增）

| 能力 | 已具备 | 本轮新增 |
|------|--------|----------|
| 基础 CRUD + urlHash 去重 | ✅ | ❌ |
| TMDB 重试 | ✅ | ❌ |
| 调度骨架（Cron） | ✅ Service/接口签名 | ❌ 本轮**实装**周期任务 |
| 限流（仅注册） | ✅ registerRateLimit | ✅ shareCreateRateLimit |
| 前端公开页 | ❌ | ✅ `/s/:urlHash` 路由 + 详情页 |

---

## 2. 路线图

| ENG | 名称 | 工作区 | 预计文件 |
|-----|------|--------|----------|
| ENG-101 | Resume 模板系统（Template + CRUD） | backend | schema/ResumeTemplate, service/ResumeTemplateService, controller/ResumeTemplateController |
| ENG-102 | Resume 版本控制（Version + 回滚） | backend | schema/ResumeVersion, service/ResumeVersionService, controller/ResumeVersionController |
| ENG-103 | Resume 附件管理（Attachment + 上传） | backend | schema/ResumeAttachment, service/ResumeAttachmentService, controller/ResumeAttachmentController |
| ENG-104 | Resume AI 摘要（Provider 抽象 + Mock） | backend | service/ai/AiSummaryProvider, service/ai/MockProvider, controller/ResumeAiController |
| ENG-201 | Share 调度骨架**实装**（schedulerService + Cron 入口） | backend | service/Cron/schedulerService, service/Cron/index.ts |
| ENG-202 | Share 创建限流中间件（shareCreateRateLimit） | backend | middleware/rateLimit/shareCreateRateLimit.ts |
| ENG-203 | Share 公开页前端路由（/s/:urlHash） | frontApps | router/share-public.ts, views/share-public/index.vue |

---

## 3. 需求规格（每个 ENG 独立小节）

### 3.1 ENG-101 — Resume 模板系统

#### 目标
- 让管理员预置模板（layout JSON + 缩略图），用户基于模板创建简历
- 提供 5 个接口：列表/详情/创建/更新/删除（仅 admin 权限）

#### 不做
- 不做模板市场（用户上传）
- 不做版本回滚模板

#### 数据模型（ResumeTemplate）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | CHAR(32) PK | uuid |
| name | VARCHAR(50) | 模板名，唯一 |
| layout | JSON | 模板布局定义 |
| thumbnail | VARCHAR(500) | 缩略图 URL |
| description | VARCHAR(200) | 描述 |
| isActive | TINYINT | 1启用 0禁用 |
| createdBy | CHAR(32) | 创建者用户ID |
| createdAt/updatedAt/deletedAt | timestamps + paranoid | |

#### 接口契约
| Method | Path | 鉴权 | 说明 |
|--------|------|------|------|
| GET | `/resume-template/list?current=1&size=20` | jwtMust | 列表 |
| GET | `/resume-template/detail/:id` | jwtMust | 详情 |
| POST | `/resume-template/create` | jwtMust + permissionMust(`resumeTemplate:create`) | 创建 |
| PUT | `/resume-template/update/:id` | jwtMust + permissionMust(`resumeTemplate:update`) | 更新 |
| DELETE | `/resume-template/delete/:id` | jwtMust + permissionMust(`resumeTemplate:delete`) | 删除 |

#### 风险
- 模板布局 JSON 结构不规范 → 字段统一 `Record<string, unknown>`，由前端校验
- 删除模板后用户已基于模板创建的简历不受影响（layout 存于 Resume.data，不引用 ResumeTemplate）

#### 验收
- 单测：`backend/.test/crossPlatformBackend/service/ResumeTemplateService.test.ts`
- curl：5 个接口全部 200

---

### 3.2 ENG-102 — Resume 版本控制

#### 目标
- 每次 `updateResume` 自动快照一份到 `ResumeVersion`，保留最近 10 个版本
- 提供回滚接口 `POST /resume-version/rollback/:versionId`

#### 数据模型（ResumeVersion）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | CHAR(32) PK | uuid |
| resumeId | CHAR(32) | 原简历 ID |
| snapshot | JSON | 完整快照（data/title/img/isPublic） |
| version | INT | 自增版本号 |
| operatorId | CHAR(32) | 操作者 |
| changeNote | VARCHAR(200) | 变更备注（可选） |

#### 接口契约
| Method | Path | 说明 |
|--------|------|------|
| GET | `/resume-version/list?resumeId=xxx` | 版本列表 |
| POST | `/resume-version/rollback/:versionId` | 回滚到该版本 |

#### 不做
- 不做 diff 视图
- 不做定时清理（上限 10 在 Service 层裁剪）

#### 风险
- 并发 update 可能产生重复版本号 → 用 `MAX(version)+1` 在事务内 SELECT FOR UPDATE
- 删除原 Resume 时级联删除版本（外键 ON DELETE CASCADE）

---

### 3.3 ENG-103 — Resume 附件管理

#### 目标
- 用户可上传证书/作品集（PDF/JPG/PNG，单文件 5MB）
- 附件关联到 Resume（一对多，软删）

#### 数据模型（ResumeAttachment）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | CHAR(32) PK | uuid |
| resumeId | CHAR(32) | 所属简历 |
| fileName | VARCHAR(200) | 原始文件名 |
| fileUrl | VARCHAR(500) | 存储路径 |
| mimeType | VARCHAR(50) | 文件类型 |
| size | INT UNSIGNED | 字节数 |
| uploadedBy | CHAR(32) | 上传者 |

#### 接口契约
| Method | Path | 说明 |
|--------|------|------|
| POST | `/resume-attachment/upload` | multipart 上传 |
| GET | `/resume-attachment/list?resumeId=xxx` | 列表 |
| DELETE | `/resume-attachment/delete/:id` | 删除（仅本人） |

#### 不做
- 不接对象存储（OSS/COS）— 落到本地 `upload/resume/`
- 不做图片压缩

---

### 3.4 ENG-104 — Resume AI 摘要

#### 目标
- 提供 `POST /resume-ai/summary/:resumeId`，调用 Provider 返回 200 字摘要
- Provider 抽象：`AiSummaryProvider` 接口 + `MockProvider` 默认实现

#### 接口
- `AiSummaryProvider.summarize(resumeData: object): Promise<{ summary: string; tokensUsed: number }>`

#### Mock Provider 实现
- 拼接 `data.title + ' ' + 第一个段落` → 截断 200 字
- 返回 `{ summary, tokensUsed: Math.ceil(summary.length / 2) }`

#### 不做
- 不接 OpenAI/通义千问（依赖内网 npm 仓库无法保证）
- 不做用户自定义 prompt

#### 风险
- 摘要质量差 → 文档明确「生产环境需替换为真实 Provider」

---

### 3.5 ENG-201 — Share 调度骨架实装

#### 目标
- `schedulerService.start()` 在 main.ts 启动后**异步**启动
- 注册 3 个内置任务：
  1. `shareOfflineExpireTask`：每天 02:00 检查 30 天无访问的 share，自动下架
  2. `shareReportThresholdTask`：每 30 分钟检查 `reportCount >= 10` 的 share，自动下架
  3. `shareCategoryStatsTask`：每小时更新分类统计（mock：直接 SELECT COUNT）

#### 调度器实现
- 进程内 `setInterval` + 任务注册表 `Map<string, Task>`
- 任务定义：`{ name, cron(ms), handler, enabled }`
- **不引入第三方 cron 库**（避免新增依赖；项目内已有 `SeoCronService` 同模式）

#### 不做
- 不做分布式锁（单进程足够）
- 不做可视化控制台

#### 风险
- 进程重启丢失 in-flight 任务 → handler 必须幂等（DB 状态机校验）

---

### 3.6 ENG-202 — Share 创建限流

#### 目标
- 同一用户 1 分钟内最多创建 5 个分享
- 使用通用 `registerRateLimit` 同样的内存滑动窗口算法，复用 `recordMap` 模式但 key 用 `userId`

#### 接口
- `@middlewares([jwtMust, shareCreateRateLimit()])` 挂到 `POST /share/create`

#### 风险
- 内存存储，重启丢失限流计数 → 文档明确「仅作为软防护」

---

### 3.7 ENG-203 — Share 公开页前端路由

#### 目标
- 路径：`/s/:urlHash`
- 页面：根据 urlHash 调后端 `/share/public/by-hash/:urlHash`（本轮新增），渲染卡片（title/description/url/extractCode）
- 文案 + 按钮（复制提取码 + 跳转网盘）

#### 不做
- 不做评论/点赞 UI（保持 C 端轻量）

---

## 4. 数据模型汇总（新增 4 张表）

| 表 | 来源 | 关键索引 |
|----|------|----------|
| resume_template | ENG-101 | idx_resume_template_name (UNIQUE), idx_resume_template_isActive |
| resume_version | ENG-102 | idx_resume_version_resumeId, idx_resume_version_resumeId_version (UNIQUE) |
| resume_attachment | ENG-103 | idx_resume_attachment_resumeId |
| share_public_cache（可选）| — | 本轮**不做** |

---

## 5. 接口契约汇总（新增 11 个）

| Path | Method | 鉴权 |
|------|--------|------|
| /resume-template/list | GET | jwtMust |
| /resume-template/detail/:id | GET | jwtMust |
| /resume-template/create | POST | jwtMust + permissionMust(`resumeTemplate:create`) |
| /resume-template/update/:id | PUT | jwtMust + permissionMust(`resumeTemplate:update`) |
| /resume-template/delete/:id | DELETE | jwtMust + permissionMust(`resumeTemplate:delete`) |
| /resume-version/list | GET | jwtMust |
| /resume-version/rollback/:id | POST | jwtMust |
| /resume-attachment/upload | POST | jwtMust |
| /resume-attachment/list | GET | jwtMust |
| /resume-attachment/delete/:id | DELETE | jwtMust |
| /resume-ai/summary/:id | POST | jwtMust |
| /share/public/by-hash/:urlHash | GET | **公开** |

---

## 6. 验收清单

- [ ] typecheck 通过（crossPlatformBackend）
- [ ] lint --fix 通过
- [ ] test 通过（ResumeTemplateService / ResumeVersionService / ResumeAttachmentService / schedulerService / shareCreateRateLimit）
- [ ] 12 个新增接口 curl 冒烟
- [ ] `.docs/08-21/13-diff摘要.md` + `14-审查报告.md` + `15-标黄清单.md`
- [ ] `.docs/08-21/commit-msg.txt`

---

## 7. 标黄项（软墙）

| 项 | 等级 | 说明 |
|----|------|------|
| AI 摘要为 Mock | P2 | 生产需替换 Provider |
| 网盘爬取仅骨架 | P1 | 真实反爬实现受硬墙 1 限制 |
| Share 公开页 UI 极简 | P2 | 评论/点赞 UI 未做 |
| ResumeVersion 上限 10 在 Service 层裁剪 | P2 | 无定时清理任务 |
| 限流内存存储 | P2 | 重启丢失计数 |

---

## 8. 风险登记

| 风险 | 等级 | 缓解 |
|------|------|------|
| Migration 与已有 sync() 冲突 | 中 | migration 内 describeTable 探测 + 跳过 |
| 新增 Service 循环依赖 | 中 | 全部用 getter 注入，不在构造函数 new |
| Scheduler 启动失败阻塞 main | 中 | 用 `setImmediate` 包裹，失败仅 log |
| 公开页泄露私密分享 | 低 | urlHash 仅 64 位 SHA-256 + 仅 status=0 才返回 |