-- 0922 T5.2 验证：直插一条 tmdb 搜索缓存（q:铁血战士），供 meta-enrich 命中读取
-- 跑法（Git Bash 中文避错）："C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe" -h 127.0.0.1 -u root -p123456 admin_project < .temp/meta-cache-verify/insert-cache.sql
SET NAMES utf8mb4;
INSERT INTO tmdb_meta_cache (id, source, cacheKey, mediaType, meta, retrievedAt, hitCount, createdAt)
VALUES (
  REPLACE(UUID(), '-', ''),
  'tmdb',
  'q:铁血战士',
  'multi',
  JSON_OBJECT(
    'tmdbId', 999001,
    'source', 'tmdb',
    'mediaType', 'movie',
    'title', '铁血战士（缓存验证用）',
    'originalTitle', 'Cache Verify',
    'releaseDate', '1987-06-12',
    'year', 1987,
    'posterPath', '/cache-verify.jpg',
    'backdropPath', NULL,
    'overview', 'T5.2 缓存命中验证',
    'voteAverage', 7.2,
    'genres', JSON_ARRAY('动作', '科幻'),
    'retrievedAt', NOW(6)
  ),
  NOW(6),
  0,
  NOW(6)
)
ON DUPLICATE KEY UPDATE meta = VALUES(meta), retrievedAt = NOW(6), hitCount = 0;

SELECT cacheKey, hitCount, JSON_EXTRACT(meta, '$.title') AS title FROM tmdb_meta_cache WHERE cacheKey = 'q:铁血战士';
