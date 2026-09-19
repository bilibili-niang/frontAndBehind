# 分享列表 Out of sort memory 索引治本（2026-09-19）

## 脚本干什么

`apply-index.mjs`：给本地库 `share` 表补三条**降序复合索引**，让分享列表的真实 `ORDER BY` 走索引、不再
filesort，从而摆脱对 MySQL `sort_buffer_size` 大小的依赖。幂等，可重复执行（索引已存在则跳过）。

```bash
cd backend/apps/crossPlatformBackend
node ../../../.temp/share-sort-index-fix/apply-index.mjs
```

脚本会依次输出：当前 sort_buffer_size → 加索引前 5 个真实口径的 EXPLAIN 与执行结果 → 建索引 →
加索引后同一批口径的 EXPLAIN 与执行结果 → share 表现有索引清单。

## 背景（为什么又要做一次）

`.temp/tmdb-foreign-movie-demo/readme-incident-sort-memory.md`（2026-09-14）那次处置记了两步：
`SET GLOBAL sort_buffer_size = 4M` 止血 + `idx_share_status_viewCount` 索引"治本"。本次复发查下来：

1. **索引没治到真实 SQL**。线上排序口径带 `id ASC` 次级键（`src/service/Share/ShareService/index.ts:85`、
   `src/repository/ShareRepository.ts:120` 等）。InnoDB 二级索引尾部隐式追加主键且同向，普通升序索引逆向扫描
   得到的是 `viewCount DESC, id DESC`，与 `viewCount DESC, id ASC` 不匹配 → 仍然 filesort。
   实测 `FORCE INDEX (idx_share_status_viewCount)` 照样 `ER_OUT_OF_SORTMEMORY`。
   当时 `fix-sort-buffer.mts:51` 的验收 EXPLAIN 用的是 `ORDER BY viewCount DESC`（漏了 `id ASC`），所以误判为已治本。
2. **止血措施不持久**。`SET GLOBAL` 是动态变量，MySQL 重启或被重设即失效。本次本地值被设回 262144
   （`performance_schema.variables_info`：SOURCE=DYNAMIC / SET_TIME=2026-09-19T07:19:06Z / SET_USER=root@localhost）。
3. **filesort 一旦触发就必爆**。share 表 3162 行、`fileTree` 列最大 467.9KB（平均 5.9KB）；256KB 的
   sort buffer 装不下待排序行。实测把投影收窄到只选 `id` 也仍然爆，所以"列表别 SELECT \*"救不了这条。

## 索引定义要点

必须是**显式降序复合索引**，且 `sourceType` 打头（`status` 不能打头：管理端列表不传 status，
以 status 为等值前缀的索引对管理端口径提供不了有序性）：

```sql
(sourceType ASC, viewCount DESC, id ASC)   -- 最热
(sourceType ASC, createdAt DESC, id ASC)   -- 最新
(sourceType ASC, updatedAt DESC, id ASC)   -- 最近更新
```

同名定义已登记进 `src/schema/share/Share.ts` 的 `@Table.indexes`（schema 是 `initDatabase()` 的真值），
新库/远程库启动即自动建。**Sequelize v6 索引字段只认 `{ name, order }` 对象写法**，
`['col','DESC']` 元组形式会抛 `The following index field has no name`（那是 ORDER BY 的语法，不是索引的）。

## 本地实测结果（sort_buffer_size 保持 262144 未调）

| 口径 | 加索引前 | 加索引后 |
|------|---------|---------|
| C端 最热 `list?sort=viewCount` | FAIL(ER_OUT_OF_SORTMEMORY) / filesort rows=1302 | OK / `idx_share_sourceType_viewCount_id` 无 filesort rows=16 |
| C端 最新 `sort=createdAt` | FAIL | OK / `idx_share_sourceType_createdAt_id` |
| C端 最近更新 `sort=updatedAt` | FAIL | OK / `idx_share_sourceType_updatedAt_id` |
| works 聚合 `findWorkShareRows` | FAIL | OK |
| 管理端列表（不传 status） | FAIL | OK |

接口层复验（dev 后端 3279，schema 改动触发热重启后再跑一遍）：三个 sort 全 `success:true`，
`total=2348`，`viewCount` 序为 `58 >= 48 >= 46 >= 41 >= 40 >= 30 >= 24 >= 23`（语义正确）；
`/share/works`、`/share/rank`、`/share/stats` 均 200。

## 线上（生产）执行实录 2026-09-19

```bash
cd backend/apps/crossPlatformBackend
node ../../../.temp/share-sort-index-fix/apply-index.mjs \
  --host 122.51.117.18 --port 23303 --user root --password '<见 .docs/09-17/P4远程库部署清单.md>' \
  --database admin_project --apply --persist-sort-buffer 4194304
```

盘点时发现线上与本地状态**不同**：线上 MySQL 8.4.11 的 `sort_buffer_size` 仍是 09-14 `SET GLOBAL` 的 4194304
（该实例自 09-14 起没重启过），所以线上一直"能跑但 6 个口径全在 filesort"——是颗哑弹，MySQL 一重启就复现
本地今天这样整片 500。share 已 3371 行、fileTree 最大 467.9KB。

执行后：3 条索引建成 + `ANALYZE TABLE`，`SET PERSIST` 成功（写入 mysqld-auto.cnf，重启不丢）。
复验 EXPLAIN——C端 viewCount/createdAt/updatedAt、works 聚合、管理端列表**全部免 filesort**；
`sort=rating` 仍 filesort 但靠持久化的 4MB 正常执行。

本地同日同步做了 `--apply --persist-sort-buffer 4194304`（索引早已存在，只补持久化），
之后 `sort=rating` 接口连打 3 次全 `success:true`。

## 仍未解决 / 待办

- **`sort=rating` 仍走 filesort**。它按 `JSON_EXTRACT(tmdbMeta,'$.rating')` 排，表达式排序无法被现有索引满足，
  实测窄投影、去掉 id 次键、CAST 成 DECIMAL 全都仍爆（256KB 下）。目前靠持久化的 4MB sort buffer 兜着；
  数据量再涨（万行级）需要虚拟生成列 + 降序索引（Sequelize v6 对生成列支持有限，要走手写 DDL）。
- `idx_share_status_viewCount`（09-14 手工建、未登记进 schema）现已被新索引覆盖，属冗余，可择机 DROP——
  本次未删（他人历史动作，线上删索引无收益有风险）。
- 若 MySQL 配置文件里显式写了更小的 `sort_buffer_size`，其优先级低于 mysqld-auto.cnf 的 PERSIST 值，
  但重装实例会丢 PERSIST 记录，迁移/重建后需重跑本脚本。
