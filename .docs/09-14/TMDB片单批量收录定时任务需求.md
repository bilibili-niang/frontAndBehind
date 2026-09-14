# TMDB 片单批量收录定时任务需求

> 日期：2026-09-14
> 作者：icestone（AI 会话 0914-pancrawl-ingest 起草）
> 状态：草稿

## 1. 背景

`backend/apps/crossPlatformBackend/scripts/ingest-tmdb-movies.mts` 是 2026-09-14 上线的 TMDB 片单批量收录脚本：拉取 TMDB discover 片单（电视剧/电影，默认 3000 部、全球热度序）→ 冷却与 share 库存过滤 → 分批逐片搜网盘链接、走生产链路（验活 → titleMatcher/TMDB 匹配 → share 入库）写入数据库。当天实测一轮 11+ 批累计导入 573 条资源，链路有效。

但它目前是**容器内手工 `nohup` 启动的脚本**，暴露出四个问题：

1. **生命周期脆弱**：脚本进程随容器共存亡。2026-09-14 19:20 部署流水线 `docker restart admin-prod` 把跑到批次 12 的脚本连带杀掉（见 [.docs/服务器信息.md](../服务器信息.md) 记录的服务器与 `scripts/run.log` 现场）；反向地，**任何 push main 触发的部署都会杀掉在跑的脚本**。
2. **启动/观测靠 SSH**：重启脚本、看进度（run.log）、查 failed.log 都要登服务器，后台管理页不可见。
3. **无法定时化**：新剧上线、片单更新后需要人工记得重跑，没有调度。
4. **失败回看原始**：`failed.log` 是服务器本地文件（当日 6 条 `url` 超长、3 条上游 500 均靠 SSH 才看到）。

项目已有一套成熟的定时任务体系（`src/cron/`：BaseJob + jobRegistry + GET /api/cron/job-types 动态 schema + 前端 `views/admin/cron` 管理页），`panCrawl.job`（网盘爬取）与 `tvFollow.job`（剧集追更）是同构先例。本需求把脚本逻辑**服务端化并注册为定时任务类型**，前后端一并接入。

## 2. 目标

1. TMDB 片单收录可在后台定时任务页创建/启停/手动触发，全程无需 SSH。
2. 单次执行时长可控（预算制，默认 ≤ 60 分钟），部署重启最多损失当前批，冷却 + 库存过滤保证重启即续。
3. 每轮执行的片单/冷却/库存过滤数量、批次进度、失败样本均可在后台执行日志中查看。

## 3. 范围

### 包含

- **后端**：
  - 新增 `src/service/PanCrawl/TmdbIngestService.ts`：脚本逻辑下沉（片单拉取 → 冷却 → 库存过滤 → 预算内分批 → 逐片 `searchPanLinks` + `persistResource` → 任务行推进），对外暴露 `runRound(config, context)`。
  - 新增 `src/cron/jobs/tmdbIngest.job.ts`（type=`tmdbIngest`）：薄壳，重入保护 + 调 `runRound` + logCron 进度/汇总。
  - `jobRegistry` 注册 + `BUILTIN_JOB_SEEDS` 补内置种子（默认 `enabled=false`，同 panCrawl 先例——管理员确认后手动启用）。
- **前端**：`views/admin/cron` 列表与 JobForm **零必须改动**（任务类型列、configSchema 动态表单、「执行」按钮全部动态生成）；仅需回归验证。
- 脚本 `scripts/ingest-tmdb-movies.mts` 过渡期保留（对齐服务端行为后标记废弃），服务端稳定一轮后删除。

### 不包含

- 不改 PanCrawl 管线本身（searchPanLinks / persistResource / 验活 / 去重口径不动）。
- 不做 AI 审查联动（收录后审查走另一条 aiReview 线）。
- 不做片单缓存表（本轮按需拉取已够，见 §9 风险 1）。
- 不动 JobForm 的调度段改造（once 日期时间选择器 / cron 校验预览），见 §9 风险 5。

### 后续

- 片单缓存表（tmdb discover 结果落库，减少 discover 调用并支持"只看新增"）。
- 收录结果周报（新增 N 部 / 覆盖热度 Top 比例）。
- movie 目录类型的独立任务拆分（当前 config 一参切换）。

## 4. 用户故事

```
作为 管理员
我想要 在定时任务页创建「TMDB 片单批量收录」任务并设定每 6 小时跑一轮
以便 不登录服务器也能持续把全球热门剧集自动收录进资源库

作为 管理员
我想要 在任务列表点「执行」立即触发一轮
以便 部署/中断后手动补跑

作为 管理员
我想要 在执行日志里看到「片单 3000 / 冷却跳过 405 / 库存跳过 60 / 待爬 2535 / 批次 3 完成：入库 30」这样的进度
以便 不 SSH 也能掌握收录进展与失败原因

作为 管理员
我想要 任务只跑我设定的批次预算就停
以便 单轮时长可控，部署重启也不会浪费太多进度
```

## 5. UI/UX

后台定时任务页（`views/admin/cron`）全部复用，无新页面：

- **创建/编辑弹窗**：任务类型下拉自动出现「TMDB 片单批量收录」；选中后按 `getConfigSchema()` 动态渲染配置字段（见 §6），调度段（cron/interval/once + 随机延迟）沿用现有表单。
- **列表**：类型列自动显示 `jt?.name`（`index.tsx:159` 既有逻辑）；「执行」按钮（`index.tsx:219`）即手动触发一轮；执行中再触发弹出既有「任务正在执行中，本次触发已跳过」提示。
- **执行日志**：查看详情里按 step 级日志读进度（结构见 §6 logCron 约定），失败样本（title + 错误摘要）随日志 data 展示。
- **边界状态**：轮内无可爬片名（全部被冷却/库存拦截）→ success +「本轮无待爬片单」；连续 3 批零导入熔断 → failed + 原因说明，与脚本现有口径一致。

## 6. API 契约

**不新增接口**，全部复用现有契约：

| 接口 | 用途 | 改动 |
|------|------|------|
| `GET /api/cron/job-types` | 返回 jobRegistry 全部类型含 configSchema | 注册后自动带出 `tmdbIngest` |
| `POST /api/cron`（创建）/ `PUT /api/cron/:id` | 任务 CRUD，config 落 `cron_config` JSON | 无 |
| `POST /api/cron/:id/trigger`（手动执行） | scheduler.executeJob(manual) | 无 |
| `GET /api/cron/logs`（执行日志） | logCron 记录的 step/终态 | 无 |
| `GET /api/pan-crawl/task/list` | 爬取任务行现场（每批一个任务行） | 无 |

**configSchema（新增类型的核心产出）**：

```typescript
// tmdbIngest.job.ts getConfigSchema()
{
  fields: [
    { key: 'catalogType', label: '片单类型', type: 'select', default: 'tv', required: true,
      options: [{ value: 'tv', label: '电视剧' }, { value: 'movie', label: '电影' }] },
    { key: 'targetTotal', label: '片单拉取上限', type: 'number', default: 3000, min: 20, max: 5000,
      placeholder: '每轮按预算×1.5 按需拉取，不超过此上限' },
    { key: 'batchBudget', label: '单轮批次预算', type: 'number', default: 4, min: 1, max: 20,
      placeholder: '每批 50 部实测 7~25 分钟，4 批约 30~100 分钟' },
    { key: 'batchSize', label: '每批片数', type: 'number', default: 50, min: 10, max: 100 }
  ]
}
// 写死不暴露：片间隔 2s、连续 3 批零导入熔断、每片链接上限 8（与 runTask 一致）、
// 冷却 10 天（PAN_CRAWL_COOLDOWN_DAYS 同口径）、库存过滤判定（tmdbId + title 归一化双条件）
```

**logCron 进度约定（可观测性核心）**：

```
step  片单拉取完成: tv 3000 部（discover 152 页）
step  过滤: 冷却跳过 405 / 库存跳过 60 / 待爬 2535（本轮预算 4 批 × 50 = 200 部）
step  批次 1/4 完成: 入库 6 / 重复 76 / 失败 0（累计导入 6）任务行 <taskId>
step  批次 1 失败样本: 阿基拉 | Data too long for column 'url'   ← 失败时逐条/样本
success/failed 终态: 本轮 4 批 入库 X / 重复 Y / 失败 Z，耗时 N 分钟
```

## 7. 数据模型

**无表结构变更**。全部复用现有存储：

| 表/字段 | 用途 |
|---------|------|
| `cron_job`（type=`tmdbIngest`, config JSON） | 任务定义 + 调度 |
| `cron_log` | 轮级进度与终态（logCron） |
| `pan_crawl_task`（mode=`manual`, remark=`TMDB 批量收录 批次N`） | 每批一个任务行，后台爬取任务列表可见 |
| `pan_crawl_keyword`（source=`tmdb_ingest_<taskId>`） | 冷却过滤 + 统计 |
| `share`（urlHash 去重 / tmdbMeta / fileTree） | 收录落点 |

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 上一轮未跑完又到调度点（或手动重复触发） | 查 `pan_crawl_task` 中 remark 前缀 `TMDB 批量收录` 且 status=running 的行，存在则 skip 并记日志（**只判本类型**，不干扰普通 panCrawl 任务的 running 判定） |
| 部署导致容器重启、轮中途中断 | scheduler 启动路径已有僵死 running 重置；冷却 + 库存过滤使下轮自然续跑，最多损失当前批 |
| 待爬片名全部被过滤 | success + 「本轮无待爬片单（冷却 X / 库存 Y）」 |
| 连续 3 批零导入 | 熔断终止本轮，failed + 原因（保留脚本现有 `EMPTY_BATCH_ABORT` 口径） |
| TMDB discover 请求失败/限流 | 单页重试 1 次，仍失败则用已拉到的部分片单继续并在日志注明；拉到 0 部才 failed |
| 单片搜索/入库异常 | 逐片 try/catch，计数 + 样本进 logCron，不中断本轮（脚本现有口径） |
| UAPI 搜索限流 429 | 链路已有「提前终止当前关键词」逻辑；批次统计如实记录 |
| 任务被管理员停用后到调度点 | scheduler 已按 enabled 拦截，无需额外处理 |

## 9. 风险

| # | 风险 | 应对方案 |
|---|------|---------|
| 1 | 每轮全量重拉 discover（3000 部 ≈ 152 请求）浪费 TMDB 配额 | **按需拉取**：本轮拉取上限 = min(targetTotal, batchBudget × batchSize × 1.5)；热度序前段稳定，后续轮拉前几十页即可覆盖预算 |
| 2 | 服务端化与脚本行为漂移（过滤口径不一致导致重复爬或漏爬） | 过滤逻辑（冷却 + tmdbId/title 库存判定）下沉为 TmdbIngestService 单一实现；脚本退役前改为仅提示"请用定时任务"，不再独立维护 |
| 3 | running 判定误伤：把普通 panCrawl 任务的 running 当成自己未完成 | 判定限定 `remark LIKE 'TMDB 批量收录%'`（本类型任务行独有前缀），不查全量爬取任务 |
| 4 | 长批次阻塞调度线程 | executeJob 为异步 fire-and-forget 体系，job 内串行批次不阻塞其他任务调度；预算制保证单轮时长上限 |
| 5 | **与进行中的定时任务改造冲突**（0914-ai-review-run 会话正在改 JobForm 调度段 + cron/index.scss，未提交） | 本需求前端零必须改动、不改 JobForm；落地排期放在其改造合入之后，回归时以改造后表单验证「新类型 + 新调度控件」组合；后端文件面（jobs/tmdbIngest.job.ts、TmdbIngestService）与其（aiReview.job.ts、AiReviewService）不相交，仅 jobs/index.ts 与 BUILTIN_JOB_SEEDS 两处需 rebase 时注意 |
| 6 | 与 tvFollow（剧集追更）职责混淆 | 边界：tvFollow 对**库内已有剧集**追新集；tmdbIngest 从**片单冷启动收录新作品**。互为补充，两者各自的冷却机制独立（前者轮询状态、后者 keyword lastUsedAt），不会重复收录同一资源（urlHash 兜底） |
| 7 | 兼容性：已存在的 `keyword` 表中 `tmdb_ingest_*` 来源记录 | 直接复用为冷却依据，无需迁移；share 表 urlHash 去重保证切换期无重复入库 |

## 10. 验收标准

- [ ] 定时任务页创建 `tmdbIngest` 任务：类型下拉出现「TMDB 片单批量收录」，config 字段按 schema 渲染并可保存
- [ ] 手动「执行」触发一轮：按预算跑批次后终态 success，执行日志可看到片单/过滤/批次进度/终态四类 step
- [ ] 后台爬取任务列表可见每批任务行（remark=`TMDB 批量收录 批次N`）与实时统计推进
- [ ] 轮中重复触发被 skip 且有日志；普通 panCrawl 任务不受影响可并行
- [ ] 库存过滤生效：已被收录作品（tmdbId 命中或 title 归一化命中）不再出现在待爬清单
- [ ] 停用任务后不再调度；启用后冷却 + 库存过滤保证增量续跑，无重复入库（urlHash）
- [ ] 连续 3 批零导入时本轮熔断并给出 failed 日志
- [ ] 内置种子默认停用，不出现在无管理员确认的自动调度里
- [ ] 回归验证基于另一会话改造后的 JobForm（日期时间选择器 + cron 预览）创建本类型任务无冲突
