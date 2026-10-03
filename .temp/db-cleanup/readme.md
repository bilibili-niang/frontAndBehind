# db-cleanup（2026-10-04 执行 .temp/db-audit 审计结论）

流程：mysqldump 全量备份 → 单条 ALTER 一次重建（6.8s）→ 接口冒烟 → 浏览器回归。

| 文件 | 说明 |
|------|------|
| `ddl.mts` | 执行脚本：DROP recoveryPages / url→varchar(2000) / DROP idx_share_status_viewCount / DROP idx_share_title |
| `backup/share-20261004-031110.sql.gz` | 备份（15MB gz，71 INSERT 批）。回滚：`zcat backup/share-*.sql.gz \| mysql -h... -u... -p... admin_project` |

结论与核验数据见 `../db-audit/readme.md` 执行记录节。
