# 存量书类 notFound 逐条修复脚本

> 规格：`.docs/12-02/存量notFound修复脚本设计.md`
> 目录按 team-lead 指定放在 `.temp/notfound-book-fix/`（规格 §4.2 示例写的是 `.temp/ai-name-recognition/`，此处按主理人口径执行）。
> **本目录只提供代码与验证工具；真实 dry-run/写回由 team-lead 在网络连通后执行，工程师侧未连生产库。**

## 文件

| 文件 | 作用 |
|---|---|
| `core.mts` | 纯逻辑 + 依赖注入：判定/清洗（复用治本 helper）、三 outcome 分流、守卫、SQL/参数生成、CLI/连接守卫。零生产库依赖，可单测 |
| `fix-notfound-book.mts` | 入口：CLI、本地 initDatabase、生产 mysql2 双连接自检、逐条处理 + 事务写回 + 进度文件 |
| `fix-notfound-book.test.mts` | 26 个纯内存单测（mock provider，零生产库/零网络） |
| `sql-check.mts` | 全量 SQL 本地验证器：13 条 SQL 逐条 EXPLAIN + 只读 SELECT（零写入，仅连 127.0.0.1） |

## 运行（在 `backend/apps/crossPlatformBackend` 下）

```bash
# 1) 连通性/清洗抽检（零写库，进度写 .dryrun 文件）
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --dry-run --limit=20

# 2) 试写单条（网络恢复 + 先备份后）
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --force --only=<id>

# 3) 灰度批次 / 断点续跑
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --force --limit=200
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --force
```

可选参数：`--only=id1,id2`、`--retry-failed`（把 failed 行重新纳入）、`--interval-ms=800`（默认 800ms）、`--book-only`（默认即只修书，无需额外传）。
`--dry-run` 与 `--force` 必须且只能指定其一，否则 exit 2。

## 安全边界

1. **双连接**：生产 `share` 读写走独立 `mysql2/promise`，参数只读 `.env.development`（密码不打印）；`initDatabase()` 只连本地回环库（`.env`），且显式 `DB_DROP_UNREGISTERED=false`。启动顺序硬要求：**读两端配置 → 打印 host/port/database（不含密码）→ 断言本地回环且两端不同 → 才 `initDatabase()` → 才建立 mysql2 生产连接**；断言失败 exit 2，绝不出现「先污染生产再被拦截」。
2. **范围**：仅 `tmdbId=0 + notFound=true + mediaType='movie' + source='tmdb'` 且标题命中 `inferBookByTitle`（书名号+电子书格式）的书类；排除 `deletedAt`、`manualMatch`、`aiReviewStatus='offline_illegal'`、`sourceType<>'crawl'`。影视 notFound 本期不纳入，JS 侧再用同一 helper 二次复核。
3. **共享口径**：判定与 query 清洗直接 import `MetaEnrichService/bookTitle`（治本抽出的纯函数模块），**不复制正则**；**禁止调用** `MetaEnrichService.enrichForIngest` / `writeBack`（会写本地 sequelize 库）。
4. **SQL 坑**：MySQL 8.4 上 `JSON_TABLE` 放 `EXISTS` 相关子查询恒 0，故用逗号 JOIN + `DISTINCT`。启动打印候选池计数（带 8 个过滤条件，实测约 811；只做下限 100 的空跑守卫）与书类强信号计数（约 257，仅展示，不再用 12070 全量口径卡候选池）。
5. **三 outcome**：
   - `matched`：单事务写 `share.tmdbMeta/metaMatchStatus/updatedAt`（id + 读时 title 快照 + 仍 notFound 三条件，`affected!==1` → rollback 记 failed），并镜像主绑定 `share_item`（`e:` 键、matched、置信度 0.9）与 `share_item_map`（evidence/contentConfidence NULL），删除旧无证据边与无边旧 item；带证据边不动。
   - `not_found`：只刷 `tmdbMeta.retrievedAt`（ISO now），保留 notFound/source/mediaType/tmdbId 原值，不动 metaMatchStatus、不写 item/边（7 天防重查）。
   - `failed`：源异常/熔断/无 query/事务冲突 → **零写库**，可用 `--retry-failed` 重跑；绝不把异常当查无、绝不把 notFound 改成 matched。
6. **命中判定**：`googlebooks → douban`，每源最多 5 个 book 候选；正外部 ID + 书籍源 + `mediaType=book` + 非空标题 + `guardFirstHitByTitle`（互相包含或 dice≥0.3）；posterPath 为空仍算命中。一源异常另一源命中 → matched，报告记 partial。
7. **限流**：逐条串行，条间默认 800ms；连续失败 10 条自动暂停，防源整体封禁时空转。

## 进度与报告

同目录四类文件，dry-run 用 `.dryrun` 后缀隔离：

- `fix-notfound-book.progress[.dryrun].jsonl`：每行 `{id, done, outcome, detail, at}`；三种 outcome 都落行（含 failed），断点依据。
- `fix-notfound-book.report[.dryrun].jsonl`：逐条明细（title、清洗后 query、命中源、候选、相似度、errors、partial、outcome）。
- `fix-notfound-book.live[.dryrun].log`：`tail -f` 实时日志。
- `fix-notfound-book.summary[.dryrun].txt`：进度/命中/查无/失败/耗时/ETA 快照。

## 单测

```bash
cd backend/apps/crossPlatformBackend
npx cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../../.temp/notfound-book-fix/fix-notfound-book.test.mts
```

21/21 通过：清洗与行级守卫、三 outcome 分流（含 partial/熔断/无 query）、相似度守卫、写回字段（含 not_found 不动 status）、CLI 互斥、连接边界、断点续跑、连续失败暂停。

## SQL 全量验证（本地 MySQL，零写入）

```bash
cd backend/apps/crossPlatformBackend
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/sql-check.mts
```

13 条 SQL（2 条计数、2 条捞数、3 条 UPDATE、2 条 INSERT/upsert、2 条 DELETE、2 条入口只读 SELECT）逐条 EXPLAIN + 只读实跑，并校验占位符个数与参数个数一致。已实测全部通过。

## 尚未执行的验收项（由 team-lead 执行）

- §5.1 provider 连通探针（写本地缓存属预期）。
- §5.2 dry-run 20 条抽检（人工抽查 5 条：query 去《》与后缀簇、候选 mediaType=book、相似度、outcome 分布）。
- §5.3 单条真实写回前后只读 SQL 对比 + 备份；§5.4 回归 SQL；§5.6 灰度 200 条观察 24h。
- 生产 works 聚合缓存 TTL 需运维确认（脚本不调本地 `invalidateWorksCache`，对生产无效）。
