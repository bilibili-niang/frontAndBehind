-- cron_job 归档恢复（按需使用）
--
-- 用法：把 archive-<日期>.json/.csv 清单里的 id 列表填入下方 IN (...)，
-- 或按 type/name 精确匹配单条恢复。deletedAt 置回 NULL 即恢复为可编辑任务
-- （enabled 仍为 0，恢复后默认禁用态，需手动启用——防误恢复立即调度）。

-- 恢复指定 id（示例，替换为实际 id）：
-- UPDATE cron_job SET deletedAt = NULL, updatedAt = NOW()
-- WHERE id IN ('<id1>', '<id2>') AND deletedAt IS NOT NULL;

-- 恢复后启用（确认无冲突再执行）：
-- UPDATE cron_job SET enabled = 1, updatedAt = NOW()
-- WHERE id IN ('<id1>', '<id2>');
