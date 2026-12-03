-- 生产库 originalTitle 生成列口径抽查（只读，不写任何表）
-- 用途：验证 5cd12fbb ngram FULLTEXT 优化 §4.1 风险——确认 tmdbMeta.originalTitle 均为标量 STRING
-- 执行：在生产库客户端直接跑；结果仅为读操作
-- 背景：生成列定义 = JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.originalTitle'))
--       本地 MySQL 8.4.5 实测：ARRAY/OBJECT/INTEGER 也会被序列化成文本并被 LIKE/MATCH 命中子串，
--       但短语边界与标量不同，故仍需确认生产实际形态。

-- 1) 类型分布（期望：STRING + NULL 两类，其余为风险）
SELECT
  JSON_TYPE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) AS jtype,
  COUNT(*) AS cnt,
  MIN(originalTitle) AS sample_min,
  MAX(originalTitle) AS sample_max
FROM share
GROUP BY jtype
ORDER BY cnt DESC;

-- 2) 非标量行明细（若 1) 出现 ARRAY/OBJECT/INTEGER/BOOLEAN，逐行确认）
SELECT id, title, originalTitle, JSON_EXTRACT(tmdbMeta, '$.originalTitle') AS raw
FROM share
WHERE JSON_TYPE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) NOT IN ('STRING', 'NULL')
LIMIT 50;

-- 3) ngram MATCH 与 LIKE 结果集对照（在待验证关键词上两部分 id 集合应完全一致）
--    用法：把下方 3 处 '三体' 换成目标词；关键词须 ≥2 字符且不含全角标点/emoji
--    （含全角标点/emoji 的词走 LIKE 降级，无需对照）
SELECT 'LIKE' AS src, GROUP_CONCAT(id ORDER BY id) AS ids
FROM share
WHERE title LIKE '%三体%'
   OR JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) LIKE '%三体%'
UNION ALL
SELECT 'MATCH' AS src, GROUP_CONCAT(id ORDER BY id) AS ids
FROM share
WHERE MATCH (`share`.`title`, `share`.`originalTitle`) AGAINST ('"三体"' IN BOOLEAN MODE);

-- 4) 对照样例（含空格多词 / 超长词，本地已验证一致，生产可抽查）
-- SELECT 'LIKE' AS src, GROUP_CONCAT(id ORDER BY id) FROM share WHERE title LIKE '%黑镜 movie%' OR JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.originalTitle')) LIKE '%黑镜 movie%'
-- UNION ALL
-- SELECT 'MATCH', GROUP_CONCAT(id ORDER BY id) FROM share WHERE MATCH (`share`.`title`, `share`.`originalTitle`) AGAINST ('"黑镜 movie"' IN BOOLEAN MODE);
