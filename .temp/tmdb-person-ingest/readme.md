# tmdb-person-ingest（按演员触发 TMDB 收录轮）

## 干什么

按演员名收录其参演电影进 share 库：TMDB `search/person` 命中演员 → `discover/movie with_cast` 分页拉片单（热度序、上映 ≤90 天前），下游与全球热度收录轮**完全同链路**（冷却过滤 → 库存过滤 → 分批建 `pan_crawl_task` 任务行 → 逐片 `searchPanLinks` 爬网盘 → `persistResource` 验活/匹配/入库/去重）。

## 能力出处（正式代码，非脚本私有）

- `src/service/PanCrawl/TmdbIngestService.ts`：`TmdbIngestConfig.personName`（2026-11-05 新增）——核心实现
- `src/service/Workflow/nodes/tmdbIngestRound.ts`：configSchema 加 `personName`——工作流画布可配
- `src/cron/jobs/tmdbIngest.job.ts`：configSchema 加 `personName`——定时任务表单可配

本脚本只是 service 的命令行薄壳（等价于工作流节点 run 做的事），用于无服务状态下手动触发。

## 运行

```bash
# 必须 cd 到 app 目录 + --tsconfig（tsx 解析被引模块内部的 @/ 别名）
cd backend/apps/crossPlatformBackend
npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/run.mts "梁家辉" 1 30
#                                                演员名 ─────────┘ │  └ 每批片数(默认30)
#                                              单轮批次预算(默认1) ─┘
```

- 连接库：本地 `.env`（127.0.0.1:3306 隧道=**公司侧本地库**，schema 停在工作流上线前）——**生产库直连见下方「生产执行口径」**
- 互斥：`hasRunningRound()` 命中（「TMDB 批量收录」前缀任务行 running）退出码 2 拒绝启动
- 断点续跑：冷却（keyword lastUsedAt）+ 库存过滤天然去重，重复执行自动续量
- ⚠️ 本地跑前提：本机 Node 能出外网访问 api.themoviedb.org——**公司网络不通**（实测 12s 超时），需在能出外网的环境跑

## 脚本清单

| 脚本 | 用途 |
|---|---|
| `run.mts` | 按演员触发收录轮（本地直跑 service，需外网） |
| `inspect.mts` | 查库内现有 TMDB 定义与 cron 模板（本地库口径，已过时） |
| `probe-prod.mts` | **生产库直连探测**（122.51.117.18:23303）：workflow 表/TMDB 定义模板/cron 模板/容器存活 |
| `probe-health.mts` | 生产库容器健康侦察（cron_job 调度全景，判断容器死活） |
| `setup-one-shot.mts` | **生产库装配一次性收录**：插入定义+cron 触发器（幂等） |
| `watch-progress.mts` | 收录进度监视（快照式，可重复执行） |
| `disable-one-shot.mts` | 收敛后收尾：禁用触发器+禁用定义（先打印终态） |

## 生产执行口径（2026-11-05 实战路线）

> 本地直跑行不通（公司网 TMDB 不通+本地隧道库非生产库），实战走「能力部署 → 生产库装配 → 容器重启自动执行」：

1. **能力部署**：personName 能力三文件 push main（`eaf055ee`）→ webhook 部署链路生效
2. **生产库装配**：`setup-one-shot.mts` 直写生产库（122.51.117.18:23303，admin_project）——定义 #39 + 触发器 cron_job `657428acc9319cae216c742258a1459f`（interval 10min，running 互斥自动续跑）
3. **触发执行**：push 空提交（`0c6c5777`）→ webhook 部署 `docker restart admin-prod` → scheduler init 捞起触发器自动跑
4. **盯进度**：`watch-progress.mts`（pan_crawl_task 的「TMDB 批量收录·梁家辉 批次N」任务行）
5. **收尾**：`disable-one-shot.mts`（先打印终态再禁用触发器+定义）

## 执行记录

| 日期 | 动作 | 结果 |
|---|---|---|
| 2026-11-05 | 本地验证轮（1×30） | ❌ TMDB 搜索超时——公司网 Node 直连 api.themoviedb.org 不通（12s timeout） |
| 2026-11-05 | 生产库探测 | ✅ 23303 直连打通，workflow 四表齐全，def#24 模板抄取；发现 **admin-prod 容器自 11-04 11:21 调度全停**（既有故障，API 502 根因） |
| 2026-11-05 | 装配生产库 | ✅ 定义 #39 + 触发器 cron_job 装配完成（config 曾误写空，已修复为 {definitionId:39}） |
| 2026-11-05 | push 部署重启 | ⚠️ `0c6c5777` push 后容器未恢复（仍 502），触发器 runCount=0 未被捞起——**容器停摆需人工上服务器排障**（docker logs admin-prod / tail /opt/webhook-hooks/deploy-backend.log） |
| 2026-11-05 | 通道失效 | ⚠️ 23303 转为 EHOSTUNREACH（频繁连接触发服务器侧封禁或安全组变更）；9000 webhook 仍活 |

> **待办**：容器恢复后触发器自动执行收录（每 10 分钟一轮直到库存收敛）；跑完执行 `disable-one-shot.mts` 收尾。

## 注意

- `personName` 仅支持 `catalogType=movie`（service 层校验，tv+演员 直接 ok=false 返回）
- 任务行 remark 格式变为 `TMDB 批量收录·梁家辉 批次N`——`hasRunningRound`/`getLiveProgress` 按 `TMDB 批量收录%` 前缀 LIKE 匹配，兼容不破
- 脚本**不调** `initDatabase()`（不触发建表/清表安全阀），仅连接既有库读写
