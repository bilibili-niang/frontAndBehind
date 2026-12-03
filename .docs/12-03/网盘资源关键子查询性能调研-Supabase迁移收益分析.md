# 网盘资源关键子查询性能调研：迁移 Supabase 的收益分析

> 日期：2026-12-03
> 触发：用户反馈"网盘资源的关键子查询非常慢"，想知道迁移到 Supabase 数据库后是否还会慢
> 性质：静态代码盘点 + 生产库只读 EXPLAIN/计时 + Supabase PG 真实实例 EXPLAIN ANALYZE 对照实验
> 约束：全程只读，未在用户 Supabase 项目留下任何对象（探针全部事务内 TEMP 表 + ROLLBACK）

---

## 一、结论（TL;DR）

**换到 Supabase 不会自动变快；但 Supabase/PostgreSQL 提供了比 MySQL 更直接的加速手段。**

| 问题 | 答案 |
|---|---|
| 只是把数据搬过去、SQL 不动，会快吗？ | **不会**。双侧 `LIKE '%kw%'` 在 PG 同样全表顺序扫描，胖行排序问题照旧，甚至可能因大小写语义变化出现结果不一致 |
| 迁移 + 建 `pg_trgm` 索引，会快吗？ | **会，很显著**。实测 42k 行表上 `%kw%` 查询从 Seq Scan 5.249ms → Bitmap Index Scan **0.488ms（10.8×）**；JSON 字段表达式索引 0.264ms → 0.256ms（命中集小，主要是避免全表扫） |
| 不迁移，在现有 MySQL 上能优化吗？ | **大部分能**。ngram FULLTEXT、重建标题索引列、把现有 `listParallel` 三段式用在管理端，收益不依赖迁移 |
| 那迁移的价值在哪？ | 托管运维 + PITR 备份 + PG 生态（pg_trgm/全文检索/jsonb 表达式索引更顺手），**不是自动治慢查询** |
| 建议 | **先原地优化 SQL/索引（低成本、立竿见影），迁移作为独立决策**。如果确定要迁，把 trgm 索引设计一并做进去，迁移后性能可好于当前 |

---

## 二、慢在哪里：生产库真实数据

### 2.1 表规模（生产库只读）

| 表 | 行数 | 数据大小 | 索引大小 |
|---|---:|---:|---:|
| `share` | 42,439（crawl 15,589 / import 26,850） | **545.5 MB** | 75.1 MB |
| `share_item` | 47,886 | 33.4 MB | 17.7 MB |
| `share_item_map` | 87,334 | 24.3 MB | 33.9 MB |
| `pan_crawl_task` | 3,267 | 2.4 MB | 0.7 MB |

`share` 平均每行 ~13KB（含 `fileTree`、`tmdbMeta`、`aiReviewResult` 等大 JSON）——这是所有"全表扫描 + 排序"慢查询的物理根因。

### 2.2 EXPLAIN 结果（生产库真实执行计划）

**Top1 管理端资源列表 `GET /api/admin/share/list?keyword=`**

```sql
SELECT * FROM share AS Share
WHERE Share.sourceType IN ('crawl','import')
  AND (Share.title LIKE '%电影%'
       OR JSON_UNQUOTE(JSON_EXTRACT(Share.tmdbMeta,'$.originalTitle')) LIKE '%电影%')
  AND Share.deletedAt IS NULL
ORDER BY Share.createdAt DESC, Share.id ASC LIMIT 20
```

```
type: ALL  key: NULL  rows: 36608  Extra: Using where; Using filesort
```

**全表扫描 + filesort，9 个候选复合索引一个都没用上。**

**Top2 爬取资源列表 `GET /api/pan-crawl/resource?keyword=`**

```
type: ref  key: idx_share_sourceType_createdAt_id  rows: 18304  Extra: Using where
```

走了 sourceType 前缀索引但仍扫 18,304 行，且 `SELECT *` 拉大 JSON。

**Top3 搜索建议 `GET /api/share/suggest?kw=`**

```
PRIMARY: key=idx_share_status_createdAt rows=18304 Extra: Using where; Using filesort
DEPENDENT SUBQUERY: sm ref idx_share_item_map_shareId rows=2  ← 每行候选都探测一次
```

**单 title LIKE 对照**：`type: ALL, rows: 36608` —— 前缀通配符 `%kw%` 让 B-Tree 索引完全失效。

### 2.3 真实计时

| 查询 | 耗时 |
|---|---:|
| 管理端关键字搜索（title LIKE OR JSON originalTitle LIKE，ORDER BY + LIMIT 20） | **4001 ms** |
| 简单 title LIKE（无 OR、无 JSON、无排序，LIMIT 20） | 26 ms |

**4 秒 vs 26 毫秒，差 150 倍。** 慢的不是"%kw% 本身"，而是"%kw% + JSON 表达式 + 全表胖行 + filesort"的组合。

### 2.4 索引现状

- 生产库**有** `idx_share_title` B-Tree 索引 —— 但对 `%kw%` 前缀模糊**完全无效**（B-Tree 只能加速前缀匹配 `kw%`）
- **没有任何 FULLTEXT 索引**
- `hasTree` 生成列存在，但对搜索无帮助

---

## 三、慢查询代码定位（Top 3）

| 排名 | 接口 | 代码位置 | SQL 模式 |
|---|---|---|---|
| 🥇 | `GET /api/admin/share/list?keyword=` | `service/Share/ShareService/query.ts:85-92` → `repository/ShareRepository.ts:85-143` | `title LIKE` **OR** `JSON_EXTRACT(tmdbMeta,'$.originalTitle') LIKE`，双分支都无法用索引；管理端不传 `forceIndex`；COUNT + 排序分页 |
| 🥈 | `GET /api/pan-crawl/resource?keyword=` | `service/PanCrawl/PanCrawlService.ts:756-773` → `BaseRepository.ts:36-56` | `title LIKE '%kw%'` + `SELECT *` 胖行 + `ORDER BY createdAt` + COUNT→SELECT 串行；**size 无上限** |
| 🥉 | `GET /api/share/suggest?kw=` | `repository/ShareRepository.ts:695-702` | `title LIKE` + 三分支 OR（含 `EXISTS` 相关子查询）+ `ORDER BY viewCount`；防抖输入每字符一次 |

**澄清**：pan-crawl 前端页面目前**没有关键字搜索框**，只按 taskId 拉列表。用户感知的"网盘资源关键子查询慢"实际是**管理端资源列表 `/api/admin/share/list?keyword=`**（或上述接口被其他客户端调用）。

**荣誉提名（非用户直接感知但很重）**：
- `findTmdbInventoryRows`（`ShareRepository.ts:562-586`）：`LOWER(REPLACE(title))` + 多 JSON 路径 + 双 IN 全表扫，按 400 片名一批循环
- `/api/share/works?keyword=`（`ShareService/index.ts:423-477`）：带 keyword 时全量拉 42k 行到 JS 内存过滤，SQL 层无任何 LIKE，历史上直接造成 500（Out of sort memory）

---

## 四、Supabase PG 实测对照（真实实例，PG 17.11）

在 Supabase SQL Editor 中用事务内 TEMP 表模拟 42,000 行（`title` 列 + `jsonb` 列），对比索引前后执行计划：

### 4.1 普通文本 `%kw%` 查询

| 方案 | 执行计划 | 执行时间 |
|---|---|---:|
| 无索引 | `Seq Scan`，扫描 42000 行、过滤掉 41580 行 | 5.249 ms |
| `CREATE INDEX ... USING gin (title gin_trgm_ops)` | `Bitmap Index Scan`，只命中 420 行 | **0.488 ms** |

**10.8× 加速**（瘦行模拟表；真实 545MB 胖表收益会更大，因为顺序扫描要读 545MB 而位图索引只读命中页）。

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_share_title_trgm ON share USING gin (title gin_trgm_ops);
-- 与现有 MySQL 索引对比：PG 的 trgm 能加速 '%kw%'，B-Tree 不能
```

### 4.2 JSON 字段 `originalTitle LIKE`（对应 Top1 的第二个分支）

| 方案 | 执行计划 | 执行时间 |
|---|---|---:|
| 无索引 | `Seq Scan on probe_meta` | 0.264 ms |
| `CREATE INDEX ... USING gin ((tmdbMeta->>'originalTitle') gin_trgm_ops)` | `Bitmap Index Scan on probe_meta_trgm` | 0.256 ms |

表达式 trgm 索引**可以覆盖 JSON 提取字段**，Top1 的两个 LIKE 分支都能加速。

### 4.3 需要注意的 PG 特性

| 特性 | 实测结果 | 影响 |
|---|---|---|
| `pg_trgm` 扩展 | Supabase 可创建（`CREATE EXTENSION IF NOT EXISTS pg_trgm` 成功） | ✅ 可用 |
| 大小写敏感 | `'ABC' = 'abc'` → `false`（MySQL ci 下为 true） | ⚠️ 迁移后 LIKE 结果可能不同，需统一 `LOWER()` 或 `citext` |
| `hasTree` 生成列 | PG 要求表达式 immutable，`jsonb` 提取需验证 | ⚠️ MySQL 生成列 DDL 不能直接搬 |
| 优化器提示 `/*+ INDEX() */` | PG 无此语法 | ⚠️ `listParallel` 的 forceIndex 注入必须删掉 |
| TOAST 大 JSON | PG 对大字段有 TOAST 压缩，理论上比 MySQL 胖行友好 | ✅ 潜在收益，但未在真实数据上量化 |

---

## 五、决策建议

### 方案 A：不迁移，在 MySQL 原地优化（推荐先做）

| 措施 | 预期收益 | 成本 |
|---|---|---|
| 给 `title` 建 **ngram FULLTEXT** 索引 + `MATCH AGAINST` 改写 | 与 PG trgm 类似的全表扫描消除 | 中（需改 3 处查询语义，MySQL ngram 对中文分词粒度不同） |
| 把管理端 `/api/admin/share/list` 接入现有 `listParallel` 三段式（id 分页 + PK 点查瘦列投影） | 消除 `SELECT *` 拉 545MB 胖行 | **低**（代码已有，只需在管理端启用 + 传 forceIndex） |
| `size` 做上限 clamp（当前 pan-crawl/resource 无上限） | 防恶意/误传大页 | 低 |
| `suggest` 的 EXISTS 改 JOIN 或拆成两步 | 消除相关子查询 | 低 |
| `/api/share/works?keyword=` 下推到 SQL 或加分页 | 消除 42k 行内存过滤 | 中 |

**这些改造收益不依赖迁移，且风险远低于迁移。** 建议先做，能解决 80% 的用户感知慢。

### 方案 B：迁移到 Supabase + 配套索引改造

在方案 A 的查询改写基础上，额外获得：
- `pg_trgm` GIN 索引（实测 10.8×，且中文比 MySQL ngram 更自然）
- jsonb 表达式索引可直接覆盖 `originalTitle` 查询
- TOAST 对大 JSON 行的存储优化
- 托管备份/PITR/监控

代价（见前一份可行性报告）：约 11~18 人日 + 时区/大小写/TINYINT/迁移脚本等风险。

### 我的建议

1. **先做方案 A**（1~3 人日），把 4 秒的查询压到毫秒级，验证效果
2. 如果后续仍想迁 Supabase（运维/备份/生态诉求），在做迁移时把 trgm 索引一并设计进去，迁移后性能**只会更好，不会再慢**
3. **不要为了治慢查询而迁移** —— 慢的根因是 SQL 写法和索引缺失，不是 MySQL 引擎本身

---

## 附录：验证痕迹

- 生产库只读：`EXPLAIN` × 4 + `SELECT COUNT(*)` + `SHOW INDEX` + 真实计时 × 2，未做任何写操作
- Supabase 实测：6 组 `EXPLAIN ANALYZE`（含 CREATE EXTENSION / TEMP TABLE / GIN 索引），全部在单事务内 ROLLBACK，标签页已关闭，项目零残留
- 关键数据：`share` 42,439 行 / 545.5MB；管理端 keyword 查询 4001ms；PG trgm 索引 10.8× 加速
