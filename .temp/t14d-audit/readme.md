# t14d 生产库残留只读审计

用途：W3 生产库隔离复查——直连 `admin_project`（生产库）只读统计各文本列中以 `t14d_` 开头的残留行数，预期为 0。

- 只读：仅 `SELECT` / `information_schema` 查询，不写不删。
- 跳过 `app_log` / `illegal_request`（超大日志表，避免 LIKE 全表扫描拖慢共享实例）。
- 凭据复用 `backend/apps/crossPlatformBackend/.env.development`。
- 运行：在 `backend/apps/crossPlatformBackend` 目录执行 `node ../../.temp/t14d-audit/audit.mjs`。
