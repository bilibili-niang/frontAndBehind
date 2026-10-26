# cron_job 遗留行归档（B2）

2026-10-26 全栈优化整改产物。cron_job 表 43 行中 26 行为禁用遗留（8 条重复 contentDedup seed + 旧内置任务，含 panCrawl failCount=53 等历史脏数据），与 17 个现役任务混排。

## 文件

- `archive.sql` — 步骤化归档：先导清单人工核对 → 事务内软删（幂等）→ 三步验证
- `restore.sql` — 按清单 id 恢复模板（恢复后默认禁用态，防误恢复立即调度）

## 执行方式（需用户确认后执行）

生产库 admin_project，在 1Panel 面板 phpMyAdmin 或容器内 mysql 客户端执行 `archive.sql`，按其中步骤 1→2→3 顺序。清单建议导出 CSV 留档于本目录（命名 `archive-<日期>.csv`）。

## 幂等性

UPDATE 的 WHERE 含 `deletedAt IS NULL`，重复执行第二次命中 0 行。
