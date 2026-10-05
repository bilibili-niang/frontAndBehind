# 系列管理退役备份（2026-10-05）

随「系列管理退役」任务做的数据备份：退役前 `share_series` 全表 + `share_film.seriesId` 列数据的 mysqldump。
三表数据 3 行（自产自销、无 C 端出口），DDL/DML 已在生产执行完毕；此目录仅作回滚兜底存证。

- 系列表 DROP：`share_series`
- `share_film.seriesId` 列 + 索引 DROP
- 代码面：ShareSeries 模型/8 端点/前后端页面/路由/api 函数群全删（标签是唯一分类维度）
