-- 0922 T5.3 sweep 语义验证（SQL 级）：过期行应被清，新鲜行应保留
SET NAMES utf8mb4;
-- 插一条 40 天前的过期行 + 一条当前的新鲜行
INSERT INTO tmdb_meta_cache (id, source, cacheKey, mediaType, meta, retrievedAt, hitCount, createdAt) VALUES
(REPLACE(UUID(),'-',''), 'tmdb', 'q:过期行', 'multi', JSON_OBJECT('tmdbId', 1), DATE_SUB(NOW(6), INTERVAL 40 DAY), 0, NOW(6)),
(REPLACE(UUID(),'-',''), 'tmdb', 'q:新鲜行', 'multi', JSON_OBJECT('tmdbId', 2), NOW(6), 0, NOW(6));
SELECT '插入后' AS phase, cacheKey, retrievedAt FROM tmdb_meta_cache WHERE cacheKey IN ('q:过期行','q:新鲜行');
-- 与 MetaCacheService.sweepExpired 等价的删除（TTL 30 天基准）
DELETE FROM tmdb_meta_cache WHERE retrievedAt < DATE_SUB(NOW(6), INTERVAL 30 DAY);
SELECT '清理后' AS phase, cacheKey FROM tmdb_meta_cache WHERE cacheKey IN ('q:过期行','q:新鲜行');
-- 清理验证数据
DELETE FROM tmdb_meta_cache WHERE cacheKey IN ('q:过期行','q:新鲜行');
SELECT COUNT(*) AS remaining FROM tmdb_meta_cache;
