# db-fix-migrate 一次性写库迁移/修复/seed

**有写库副作用**，大多已执行完毕，重跑前必看脚本头注释。

## 清单

| 文件 | 用途 | 状态 |
|------|------|------|
| `init-permission-tables.ts` / `seed-user-roles.ts` / `seed-permission-data.ts` | 权限表初始化 / 角色 / 权限数据 seed | 已执行 |
| `migrate-search-providers.ts` | cron_config → pan_crawl_search_provider 迁移 | 已执行 |
| `migrate-share-urlhash-unique.ts` | share.urlHash 唯一索引迁移 | 已执行 |
| `migrate-mark-builtin-providers.ts` | 标记内置 Provider | 已执行 |
| `drop-menu-table.ts` / `drop-datapermission.mjs` / `drop-fm-database.js` | 删表/删库（危险） | 已执行 |
| `add-manual-match-column.ts` | share.manualMatch 列添加 | 已执行 |
| `repair-share-title.ts` | share 标题修复 | 已执行 |
| `retile-shares.mts` / `retile-by-tree.ts` / `R-temp-retile-shares.ts` / `tsx-retile.json` / `retile-report.md` | share 按树重分类批次 | 已执行 |
| `backfill-share-tree.ts` | QUARK/ALIYUN 全量探测回填（Step 8，含标题重决策——**勿用于"活链无树补树"目标**，会致 title 与已富化 tmdbMeta 错位） | 保留参考 |
| `migrate-status2-to-paranoid.ts` | share 存量 status=2 迁移为 paranoid 软删（deletedAt 写入，status 复位上架；删除语义切换 2026-09-15） | 已执行（5 行） |
| `clean-zombie.mjs` | 僵死任务清理 | 按需 |

运行姿势与注意事项见 [../README.md](../README.md)。
