# 未识别资源批量重审（2026-12-02）

从生产库捞出 `notFound=true` 或 `confidence<=0.5` 的历史审查数据，本地跑新 prompt + TMDB 富化，逐条写回。

## 脚本

| 文件 | 作用 |
|---|---|
| `review-unrecognized.mts` | 主脚本：识别 + 逐条写回，带进度与断点续跑 |
| `review-progress.mts` | **随时查询进度**（不初始化数据库、不调 LLM，秒级） |
| `probe-*.mts` | 只读探针（清洗验证 / TMDB 命中 / LLM 重识别） |

## 常用命令（在 `backend/apps/crossPlatformBackend` 下）

```bash
# 查进度（随时可跑，不影响正在执行的任务）
npx tsx ../../../.temp/ai-name-recognition/review-progress.mts

# 预演（dry-run 用独立进度文件，不影响正式进度）
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --dry-run --limit=3

# 正式跑 / 断点续跑（同一命令，自动跳过进度文件中已完成的 id）
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force

# 只跑指定 id
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force --only=id1,id2
```

## 进度可见性

- 控制台/实时日志：每条形如 `[018/223 8.1%] 标题 ✅ 命中 N 项并写回`
- `review-unrecognized.live.log`：实时日志（随时 `tail -f`）
- `review-unrecognized.summary.txt`：摘要快照（进度/成功失败数/命中 works/预计剩余分钟）
- `review-unrecognized.progress.jsonl`：**断点续跑依据**，每条写库成功后追加一行；重跑自动跳过已完成 id
- `review-unrecognized.report.jsonl`：逐条结果明细

> dry-run 的进度/日志/报告带 `.dryrun` 后缀，与正式任务隔离。

## 安全边界

1. 生产库读写走独立 mysql2（`.env.development`），**绝不**让 `initDatabase()` 指向生产库（它会 `sequelize.sync()` + 清理未注册表）。
2. `initDatabase()` 连本地库（`.env`），仅用于 LLM provider 配置 / metaCache / TMDB 缓存。
3. 筛选范围：`passed` + `suspicious`，排除 `manual-ai`（人工结论）与 `offline_illegal`（已下架违法）；可用 `--status=...` 覆盖。
4. 写回只动 `aiReviewResult.works` + item 边表，**不动** `aiReviewStatus/status/tmdbMeta` 及人工字段。
5. 每条一个事务，成功后才落进度；失败回滚且记入进度（不会重复写坏数据）。
6. MySQL 8.4 上 `JSON_TABLE` 放 `EXISTS` 相关子查询恒返回 0，必须用逗号 JOIN + `DISTINCT`。

## 2026-12-02 执行记录

- 13:52~14:12：完成根因调查与代码修复（已提交 `7a19612`）。
- 14:27：dry-run 3 条验证链路（2 命中 / 1 无命中）。
- 14:30：单条真实写回验证（`0bf624f4` 这个杀手不太冷：tmdbId 0 → 101，边表建成，人工字段未动）。
- 14:31：启动正式任务（后台）；用户反馈看不到进度 → 14:36 补上 `--progress` 查询脚本与实时摘要。
- 断点续跑验证：中途进程仍在运行，进度文件已记录 18 条；重跑 `--force` 会自动从第 19 条继续。

## 2026-12-03 自包含续跑（远程库直连，已完成）
- 本地库 `127.0.0.1:3306` 不通，`initDatabase()` 不可用且 sequelize 绝不能指向生产。新增 `resume-remote.mts`：零 sequelize，mysql2 直连生产库，配置只读 `cron_config`，LLM（生产默认 mimo）/ TMDB / RAWG / Google Books / 豆瓣全部纯 HTTP + 内存 Map；import 四个无 DB 依赖纯函数模块，其余按源码 1:1 复制。写库/合并/进度/no_hit/error rollback 边界与原脚本逐条对齐。
- 结果：**212 条全处理，123 条命中写回（works 366），78 no_hit、11 no_tree、0 error**；当前仍符合未识别条件 **89 条**（= 78+11 保留原样），写回的 123 条已从筛选集合消失。
- 产物：`resume-remote.targets-before.json`（1.19MB 写前快照）、`resume-remote.rollback.sql`（226 行回滚）、`resume-remote.progress.jsonl`（212 行断点依据）、`resume-remote.report.jsonl`。
- 安全边界：脚本 SQL 只更新 `aiReviewResult` + `aiReviewedAt`；抽样 `aiReviewStatus` 全为 passed 未变。`status` 偶有 0/1 变化系内置 aiReview 定时任务（`apply=true`）并发所致，非本脚本写入。
