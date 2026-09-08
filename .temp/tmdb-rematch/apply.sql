-- TMDB 重绑 & 错绑清理 SQL（dry-run 参考）
-- ⚠️  application 上绑带 manualMatch=true，绕过自动匹配
-- 1. clear 类：清空 tmdbMeta + 锁 manualMatch=true
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '222d822b609a4218b472de42a1f9d624'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '1d66d328c6a8454ebe0dab98e176ee8a'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'daac020b7c48457982de7328b52d5f46'; -- 真身是「暴力街区B13」单 mp4，与疾速追杀2 无关，候选无；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '3745429cc90642d8aa26e7e8b44da7a9'; -- 真身「10月28日更新」无片名，无法确认是异世界动画；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '282236bbe20f40a889d343b1ab72102e'; -- 真身「F分手清单」单 mp4，不像利兹与青鸟；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '0a5fcaa0a4b14c8da2cd5769f8600c13'; -- 真身「143700_Y元尊｜天蚕土豆｜懒人｜多人｜完结」是小说音频，非影视；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'b0ea6114b7564a81983779136f24d5f8'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '070fc1b2f5a14d5587c13256f577fe85'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '3127b0c0183c4e1589ebc56af548e80d'; -- 真身「10月17日更新」无信息；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'e437d8b6677c4a848b190648bcc36b3c'; -- 同上
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '2e5370aa10164d5fbbf06d945c3205c7'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'bbc924849151446d80b0750c1b760a45'; -- 真身=无职转生 全2季，meta=1281195 袒露 2026，错绑；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '05177cb067a44d43b5764084919af31a'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '8b119a168f51489eb91e261c3cd83513'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'f187dc7489f94de2b6fd12bef87d91fb'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '380310a79366446f9aee8cb896da5151'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '0e974b8b692e454090e428eb0c0738e0'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '29d13c930bdc453089be14ad2ef8c306'; -- 真身=The Last of Us Part II Remastered 是游戏，非影视；meta 1491661 怪异条目，清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '42fa4edce89e4725ba3ca971707b47af'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'd5722d7a43c94bffaa022aa78865598d'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '53ab2269b3a74b5094c14b8b1bea0449'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '6d04de0b63004f2eb7acd909e07d3745'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'c8bed93cd87e4456b9a53574e83ef873'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'a2d1c98d2be94046aab819eeaad4dfd1'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '36c1b33a6e8e47b9a597932012de4a5e'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '28c750e9d7b244df83a6e0a2e7883b35'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'b4ffa95f97284a168e9bdbcd58e366eb'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '94913450f09546a48405377dfc88d6d4'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'eaacbf0d211140eabd00e0b5267cf6a5'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'bbd575bbc8614f058471fb581937f1b6'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '7b54edcc985247b98b8b4ac5516981fc'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '6aeff5b81b5a4db9b4d35c21f7130b4a'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '80f4ecfe76544588a8e5ed81999e553f'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'f2a6dc20e133499dbc0cb77de2654990'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '1e62c4d6c62b4184b05aa9afa9d7cd43'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '277dba7745ef4b5c8bc8f912f9686123'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '58047021f8bb49109c2d796887e50991'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'd0d45fd842d54d159bd2fcb2fe685469'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'b6c63d8713964973a9d203075bda0426'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '490f7a630c4f431d83c40ae81ad43dfd'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'e865df817a1245838966a616da7464c0'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '09a8d8cc050e4cc990bab6e0a0dc30eb'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'afeaa0f520974831854ca8e0565e85a1'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '72e4910f8bf54a939a11c133126dec5b'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '5c3ab24f9754488facf5342debcaa31a'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '8fe70ab2a2c441479859386dd67c8685'; -- 真身=宫崎骏28部动画终极收藏版（合集），meta=4935 哈尔的移动城堡 单部；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '13816938024a447ebb2b81c31f93ba09'; -- 真身=99.9大电影 无片名信息；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '53209cd5d3fc49d2856b9f3126b0d8a5'; -- 真身=电影资源 (227) 合集目录，meta=1314481 穿普拉达的女王2 单部；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '202b0febf07640a3a46db228ee71a5b7'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = 'd36d0062d6c24f1d8d7f963adf8ac24a'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '7e3aa3ad09cc44f4bfc46aa3f6e72e06'; -- 真身=玩具总动员1-4 合集，meta=1084244 玩具总动员5 单部；清
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '4bf657ec23df421a8faab255e4bee0d9'; -- 非影视: 非影视：非影视文件后缀为主
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '5da31940b13d425ba27e07cddae45cb2'; -- 非影视: 非影视：非影视：扩展名+资源站词
UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '35cd2f83c7c448498ba21fdd8920d889'; -- 真身=玩具总动员系列 合集，meta=1084244 玩具总动员5 单部；清

-- 2. rebind 类：先清再设新 meta + manualMatch=true（手动绑定的 meta 由 controller 写，SQL 仅展示预期结果）
-- 33cc9a559e6b448284d81d5ad1af17a1: meta=1422 美版无间道风云，错绑；真无间道港版 10775
--   before tmdbId=1422 "无间道风云" (2006)
--   after  tmdbId=10775 "无间道" (2002)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = '33cc9a559e6b448284d81d5ad1af17a1'; -- tmdbMeta 由 API 写入，tmdbId=10775, mediaType=movie
-- a5bc2027801f4d1b84d9c3ff46ec7b58: 真身=小森林夏秋篇 2014.mp4，meta=448491 2018 冬春篇，错；候选 294682
--   before tmdbId=448491 "小森林" (2018)
--   after  tmdbId=294682 "小森林：夏秋篇" (2014)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = 'a5bc2027801f4d1b84d9c3ff46ec7b58'; -- tmdbMeta 由 API 写入，tmdbId=294682, mediaType=movie
-- da5f28990c024975b14c37e655330db0: 真身=犯罪都市（无年份，候选首部 2017），meta=619803 2022 第二部错
--   before tmdbId=619803 "犯罪都市2" (2022)
--   after  tmdbId=479718 "犯罪都市" (2017)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = 'da5f28990c024975b14c37e655330db0'; -- tmdbMeta 由 API 写入，tmdbId=479718, mediaType=movie
-- 091039a004f1405d8b1d7dca72d9ff90: 同上
--   before tmdbId=619803 "犯罪都市2" (2022)
--   after  tmdbId=479718 "犯罪都市" (2017)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = '091039a004f1405d8b1d7dca72d9ff90'; -- tmdbMeta 由 API 写入，tmdbId=479718, mediaType=movie
-- 467ef1becaa24f0fa9d3edf98dc409d0: 真身=浴血黑帮不朽传奇 mkv，meta=60574 剧错；重绑电影版 875828
--   before tmdbId=60574 "浴血黑帮" (2013)
--   after  tmdbId=875828 "浴血黑帮：不朽传奇" (2026)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = '467ef1becaa24f0fa9d3edf98dc409d0'; -- tmdbMeta 由 API 写入，tmdbId=875828, mediaType=movie
-- b7638877db0647308ca6a4adfcec297e: 真身=绝命毒师电影版，meta=1396 剧对；候选 559969 El Camino 电影对；重绑
--   before tmdbId=1396 "绝命毒师" (2008)
--   after  tmdbId=559969 "续命之徒：绝命毒师电影" (2019)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = 'b7638877db0647308ca6a4adfcec297e'; -- tmdbMeta 由 API 写入，tmdbId=559969, mediaType=movie
-- fabbaa4d1b1c4d37b46a8e15f3d14b1d: 同上 重绑 559969
--   before tmdbId=1396 "绝命毒师" (2008)
--   after  tmdbId=559969 "续命之徒：绝命毒师电影" (2019)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = 'fabbaa4d1b1c4d37b46a8e15f3d14b1d'; -- tmdbMeta 由 API 写入，tmdbId=559969, mediaType=movie
-- b678da02193e43dabc5dd7fb7279a439: 真身=拨云见日，meta=1489456 我住在凡尔赛的日子 错；候选 1286399 拨云见日 2024
--   before tmdbId=1489456 "我住在凡尔赛的日子" (2025)
--   after  tmdbId=1286399 "拨云见日" (2024)
UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = 'b678da02193e43dabc5dd7fb7279a439'; -- tmdbMeta 由 API 写入，tmdbId=1286399, mediaType=movie