# 线上止血：分享列表 Out of sort memory（2026-09-14）

## 事故

`/api/share/list?sort=viewCount` 等分享列表接口 500：`Out of sort memory, consider increasing server sort buffer size`。

## 根因

TMDB 目录批量收录（ingest-tmdb-movies.mts）后 share 表从 482 行涨至 1200+，且每行新增大 JSON 列（fileTree 文件树，数十 KB/行）。列表查询 `SELECT *` + `ORDER BY viewCount` 无索引可走 → MySQL filesort 把**整行（含大 JSON）**塞进默认 256KB 的 sort buffer → 几行即爆。

## 处置（两步）

1. **止血**：`SET GLOBAL sort_buffer_size = 4194304`（256KB → 4MB，动态生效无需重启）
2. **治本**：`ALTER TABLE share ADD INDEX idx_share_status_viewCount (status, viewCount)`——viewCount 排序走索引逆序扫描（EXPLAIN 确认 `Backward index scan`，无 filesort），大 JSON 行不再进 sort buffer；idx_share_status_createdAt 原本已覆盖 createdAt 排序

## 验证

- `/api/share/list?sort=viewCount` 与 `/api/share/works` 均恢复 200
- EXPLAIN：`key=idx_share_status_viewCount`，extra 无 Using filesort

## 后续注意

- sort_buffer 4M 是兜底：**rating 排序**（JSON_EXTRACT，无法走索引）在数据量继续涨时仍可能触发 filesort 大缓冲——量级过万时考虑生成列+索引
- 脚本 fix-sort-buffer.mts 可重复执行（幂等：SET GLOBAL + 索引已存在则跳过）
