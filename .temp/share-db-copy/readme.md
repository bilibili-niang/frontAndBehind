# share-db-copy：远程库镜像到本地（2026-09-16）

## 用途

把远程库（122.51.117.18:23303 / admin_project）的数据复制到本机 MySQL，
用于「资源·影片·作品三级模型」本地实验隔离（需求见 `.docs/09-16/资源影片作品三级模型需求.md`），
避免实验性 DDL/迁移脚本误伤远程数据。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `copy-all-tables.js` | **远程所有表（28 张）→ 本地全量覆盖**（用户明确要求全表；DROP+重建+分批插入，JSON 列显式 stringify，对账报表输出） |
| `copy-share-table.js` | （早期）仅 share + shareCategory 两表镜像；本地已有表时拒绝执行 |
| `copy-auth-tables.js` | （早期）user 体系表补灌 |

## copy-all-tables.js 已执行结果（2026-09-16）

28 张表行数对账全一致：share 3299 / app_log 13101 / cron_log 6246 / pan_crawl_keyword 3374 /
sharetagmap 3644 / illegal_request 594 / pan_crawl_task 682 / user 3 / 其余小表。

**注意**：远程库三级模型三表（share_film / share_film_map / share_series）当时均为 0 行
（P0 迁移数据只在旧本地库），新本地库三表由后端启动自检补建 + `.temp/three-model-migrate/migrate.js` 重灌。

## 脚本说明（copy-all-tables.js）

- 远程连接**只读**（仅 SELECT/SHOW，无任何写远程语句）
- 覆盖语义：本地旧表先 `DROP TABLE IF EXISTS` 再按远程 DDL 重建
- 分批 500 行游标流式复制；JSON 列（fileTree/tmdbMeta/recoveryPages/aiReviewResult 等）显式 stringify
- 列名反引号包裹（shareCategory 的 `order` 为保留字）
- `--skip-app-log` 可跳过 app_log/cron_log 大日志表
- 重灌方法：直接重跑即可（本身即覆盖语义）

## 本地开发切库指引

`backend/apps/crossPlatformBackend/.env.development` 已改为本地库（2026-09-16）：

```
DATABASE_HOST=127.0.0.1
DATABASE_PORT=3306
DATABASE_PASSWORD=123456
```

本地库含全部 28 张表 + 全量数据（user 体系含 icestone/admin/guest），登录与管理端功能均可本地验证。

## 本地 MySQL 环境注意（实测）

- 本地 sort_buffer_size 默认 262144，`/api/share/works` 全量排序会触发
  `Out of sort memory`——已 `SET GLOBAL sort_buffer_size = 4194304`（重启 MySQL 后失效，需重设）
- share_film.tmdbId 覆盖来的远程 DDL 是 INT，模型声明 BIGINT（custom 伪 ID 13 位时间戳越界）——
  已 `ALTER ... MODIFY COLUMN tmdbId BIGINT`（远程库下次同步模型时需对齐）
