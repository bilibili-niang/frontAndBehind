# db-audit（全库表/字段冗余审计 + 执行记录，2026-10-04，只读审计→备份→DDL 清理）

需求：用户要求检查全部数据表与字段找出冗余，并"彻底优化移除冗杂、先行备份"。三阶段完成。

## 脚本

| 脚本 | 作用 |
|------|------|
| `audit.mts` | ①孤儿表（大小写不敏感）②模型缺表 ③悬空列 ④表规模 ⑤全表列清单，输出 `audit-out.txt` |
| `../db-cleanup/ddl.mts` | 执行阶段 DDL（见下） |
| `../db-cleanup/backup/share-*.sql.gz` | mysqldump 全量备份（15MB gz，71 INSERT 批）——回滚：zcat 后重放 |

## ✅ 已执行（2026-10-04 03:13，单条 ALTER 一次重建，6.8s）

1. **DROP COLUMN `share.recoveryPages`**：提码找回下线死列（模型早已删、库列残留，非空仅 2 行）；连带删除唯一引用方 `migrations/2026-09-09-001-share-recovery-pages.ts`，全仓引用归零
2. **`share.url` varchar(1000)→(2000)**：水位 991/1000 告急扩列；模型同步 STRING(2000)
3. **DROP INDEX `idx_share_status_viewCount`**：DB 悬空索引（模型从未定义，schema 迭代残留）
4. **DROP INDEX `idx_share_title`**：实测无消费——title 查询仅 `keyword 双侧 %LIKE%`（列表）与 `LOWER(REPLACE(title,' ','')) IN`（tmdbIngest 库存过滤，函数包裹不走索引）；模型索引定义同步删除

执行后核验：20068 行数据完好、maxUrl=991 保持、剩余 13 索引与模型一致；接口冒烟（admin list / C端 list / detail worksFilms+shareItems / series list）全通过。

## ❌ 评估后不删（看似冗余实为在线功能）

- **share_film(5389) / share_film_map(9774) / share_series(3)**：系列管理在线功能读写（listSeries/assignFilmToSeries/detachSharePrimaryEdge），detail 的 worksFilms 投影仍消费——非死数据，删除=砍功能
- **idx_share_status_createdAt**：stats() 的 status 单列 COUNT 在用
- **idx_share_platform**：平台筛选/聚合在用

## 正常（非冗余）

- `app_log` 12 万行：有 dataClean.job 定期清理
- `tmdb_meta_cache`：持久缓存设计
- 5 张空表：功能位
- 死枚举零存量：status=2、aiReviewStatus='no_tree' 均 0 行
- 小写表名（sharetag 等）：库端 lower_case_table_names 行为，与模型同表非孤儿
- pan_crawl_keyword 的 keywordHash/normalizedKeyword：去重双字段均有消费

## 全库规模 top（2026-10-04）

share 104.5MB/15725行 > app_log 60MB > tmdb_meta_cache 24.6MB > share_item 23MB/21372 > share_item_map 25MB/30460 > film 三表 ~19MB（在线，保留）
