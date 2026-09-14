# TMDB 国外热门影片 → UAPI 搜索收录 Demo + 方案 B 批量脚本

## 脚本是干什么的

两个脚本，验证并实施「TMDB 影片目录当关键词池 → 现有爬取管线批量收录网盘资源」（2026-09-14 需求：收录量放大到上千条，只收上映 90 天+，方案 B 逐个执行）：

1. **run-demo.mts**：可行性验证。拉片单 → 逐片搜「片名 网盘」→ 复用 `UapiProvider` + `extractPanLinks` 提链 → 统计命中率。
2. **ingest-batch.mts**（方案 B 正式脚本，逐个执行版）：TMDB 拉「上映 90 天+」片单 → **逐片调用生产方法**入库：
   - `panCrawlService.searchPanLinks(title, '网盘')` = runTask 主循环同款搜索（UAPI + 页面探索线 + 提链）
   - `panCrawlService.persistResource(taskId, ...)` = 生产同款入库（验活 → titleMatcher/TMDB 匹配 → share.create 一次写齐 linkStatus/fileTree/tmdbMeta/标签 → urlHash 去重）
   - 每批一个真实任务行（`createTask` manual 模式 + 逐片 `updateTask` 推进统计），后台任务列表页可见完整现场
   - 失败回看：逐片 catch 写 `failed.log`（时间|片名|错误）；关键词统计/禁用走 `KeywordRepository`（与管线同口径，断点续跑靠 10 天冷却集）
3. **verify-ingest.mts**：入库字段完整性核验（最近 60 分钟 share 行按平台统计 tmdbMeta/fileTree/extractCode 覆盖率）。

## 怎么运行

```bash
cd backend/apps/crossPlatformBackend
# Demo（不写库，纯统计）
npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/run-demo.mts 15 1
# 方案 B 批量（写库；参数：<总片数> <批大小>，默认 3000 部 50/批）
npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/ingest-batch.mts 3000 50
# 入库核验
npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/verify-ingest.mts
```

## 2026-09-14 实测结论

### Demo（15 部 / page=1，全球热门未过滤）

- UAPI 15/15 成功（付费 key）；命中率 40%（page=1 一半是未上映新片拉低的）
- 平台分布 QUARK 12 / BAIDU 6 / LANZOU 2，提码率 7/20

### 方案 B 试跑（20 部、上映 90 天+ 过滤、10/批）

- 冷却跳过 8 部（demo 已搜过），实爬 12 部：**入库 20 条 / 重复 22 / 失败 0**，耗时 5 分钟
- 入库字段核验（verify-ingest.mts，20 条）：**tmdbMeta 0 缺失**、fileTree 16/20、百度 6/8 带提取码、20 条全部链接有效
- 活链无树 4 条（百度部分），属正常——后续链检/「更新文件树」任务补齐
- 每片耗时 6~20s（验活+入库链路含多次请求），50 部/批约 15~20 分钟

### 放量推算（3000 部）

- 3000 部 × 60 片/时 × 0.7 入库率 ≈ **每天 1200~2000 条**；UAPI 约 3000 次搜索/轮
- 60 批 × 20 分钟 ≈ 20 小时跑完；脚本支持断点续跑（10 天冷却集，重跑自动跳过已爬片名）
- 连续 3 批零导入自动熔断（TMDB 目录耗尽/UAPI 异常保护）

## 维护说明

- 失败清单：`.temp/tmdb-foreign-movie-demo/failed.log`（时间|片名|错误，逐条追加）
- 任务行中断处理：脚本中断任务行停在 running，由 cron 僵尸兜底（10 分钟无进度标失败）；重新运行脚本冷却集自动续跑
- TMDB discover 过滤参数：`primary_release_date.lte`（当前 = 90 天前）；改 top_rated 榜只换接口路径

