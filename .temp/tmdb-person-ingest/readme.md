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

- 连接库：app 根 `.env`（admin_project，即线上库）——收录写生产 share 表，与 cron 定时收录任务同库同口径
- 互斥：`hasRunningRound()` 命中（「TMDB 批量收录」前缀任务行 running）退出码 2 拒绝启动
- 断点续跑：冷却（keyword lastUsedAt）+ 库存过滤天然去重，重复执行自动续量

## 执行记录

| 日期 | 动作 | 结果 |
|---|---|---|
| 2026-11-05 | 首跑：梁家辉，预算 1×30（验证轮） | 见下（跑完回填） |

## 注意

- `personName` 仅支持 `catalogType=movie`（service 层校验，tv+演员 直接 ok=false 返回）
- 任务行 remark 格式变为 `TMDB 批量收录·梁家辉 批次N`——`hasRunningRound`/`getLiveProgress` 按 `TMDB 批量收录%` 前缀 LIKE 匹配，兼容不破
- 脚本**不调** `initDatabase()`（不触发建表/清表安全阀），仅连接既有库读写
