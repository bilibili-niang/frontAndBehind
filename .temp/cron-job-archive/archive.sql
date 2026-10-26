-- cron_job 遗留行归档（B2，需求见 .docs/10-26/全栈优化整改需求文档.md §5-B2）
-- 目标：软删 26 行 enabled=0 的禁用遗留任务（8 条重复 contentDedup seed + 旧内置任务），
--       现役 17 个启用任务不受影响。物理不删，可随时恢复（见 restore.sql）。
--
-- 执行环境：生产库 admin_project（1Panel mysql 容器 / 23303 端口均可）
-- 幂等性：WHERE 带 deletedAt IS NULL，重复执行第二次命中 0 行
--
-- ⚠️ 执行顺序：先跑【步骤 1】导出清单人工核对 → 再跑【步骤 2】归档 → 【步骤 3】验证

-- ========== 步骤 1：导出待归档清单（人工核对，确认无现役任务混入） ==========
SELECT id, name, type, enabled, status, lastRunStatus, failCount, createdAt
FROM cron_job
WHERE enabled = 0 AND deletedAt IS NULL
ORDER BY createdAt;

-- ========== 步骤 2：归档（软删，幂等） ==========
-- 建议包事务执行：
-- START TRANSACTION;
UPDATE cron_job
SET deletedAt = NOW(), updatedAt = NOW()
WHERE enabled = 0 AND deletedAt IS NULL;
-- 核对 affected 行数与步骤 1 清单一致后 COMMIT；不一致 ROLLBACK;
-- COMMIT;

-- ========== 步骤 3：验证 ==========
-- 3a. 现役任务数应为 17（enabled=1 且未删）：
SELECT COUNT(*) AS active_jobs FROM cron_job WHERE enabled = 1 AND deletedAt IS NULL;
-- 3b. 归档总数（预期 26，随时间可能变化以步骤 1 为准）：
SELECT COUNT(*) AS archived_jobs FROM cron_job WHERE enabled = 0 AND deletedAt IS NOT NULL;
-- 3c. 管理端定时任务页刷新，只显示现役任务；次日 cron_log 有各任务调度记录
