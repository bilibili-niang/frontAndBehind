-- 回滚 12-03 搜索优化索引（在任何一步失败时执行）
ALTER TABLE share DROP INDEX IF EXISTS ft_share_title_original;
ALTER TABLE share DROP COLUMN IF EXISTS originalTitle;
