# db-migration-audit

2026-12-06 本地库 schema 迁移专项的只读审计 / 备份 / 验证脚本。

| 脚本 | 用途 | 写库 |
|------|------|------|
| `inspect.mts` | 逐表导出列、索引、行数、权限样本到 stdout | 否 |
| `compare-models.mts` | `seq.models.rawAttributes` 与真实库逐列比对（含类型） | 否 |
| `backup-permissions.mts` | 全量备份 permissions / role_permissions 到 `.log/` | 否 |
| `verify-bootstrap.mts` | 只跑 `initDatabase()`（不启 Koa、不触发爬虫/LLM），验证启动链与迁移记录保留 | 仅启动链自身的基础数据 seed |

运行目录统一为 `backend/apps/crossPlatformBackend`，别名脚本需带 `--tsconfig tsconfig.json`。

产物留痕在 `.log/`：
- `db-schema-audit-before.json` / `db-schema-audit-after.json`
- `db-model-compare-before.json` / `db-model-compare-after.json`
- `permissions-before-alignment.json` / `role-permissions-before-alignment.json`
- `db-migration-run.log` / `db-migration-run2.log` / `db-migration-rerun.log` / `db-bootstrap-verify.log`

迁移执行器落地后，日常只用 `pnpm adminBackend:migrate` / `:status`；本目录脚本用于复核与回归。
