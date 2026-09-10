# db-inspect 只读查库/结构排查

只读性质的数据库检查脚本（SELECT / SHOW / 审计），可安全重跑。

## 清单（主要）

| 文件 | 用途 |
|------|------|
| `query-*` | 爬取失败记录 / 卡住任务 / 耗时 / 应用日志排查 |
| `check-db-time.ts` | 数据库时区核查（服务器 UTC-8 结论出处） |
| `check-indexes.ts` | 表索引检查（曾用于 slug 重复索引排查） |
| `check-keyword-table.ts` / `show-keyword-cols.ts` / `show-table-cols.ts` / `cols.mts` | 表结构/列查看 |
| `check-linkcheck-verify*.ts` / `check-pan-link 相关数据复查` | 链接检测数据核对 |
| `check-share*.js` / `check-selftest-task-row.mts` | share/任务行检查 |
| `check-default-provider.mts` / `check-provider-default.js` | 默认搜索 Provider 核查（实锤 UAPI） |
| `check-poster.mts` | 海报字段检查 |
| `rbac-count.mjs` / `run-query*.mts` / `recheck.mjs` | RBAC 计数 / 通用查询 |
| `inspect-remote-share-detail.cjs` / `inspect-task-share.js` | 远程 share 详情/任务检查 |
| `illegal-request-audit.mjs` | illegal_request 表审计 |
| `verify-migration-db.ts` / `verify-pipeline-db.ts` | 迁移/管线落库验证 |

运行姿势与注意事项见 [../README.md](../README.md)。
