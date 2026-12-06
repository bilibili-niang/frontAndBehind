# db-migration-audit

2026-12-06 本地库 schema 迁移专项的只读审计 / 备份 / 验证脚本。

| 脚本 | 用途 | 写库 |
|------|------|------|
| `inspect.mts` | 逐表导出列、索引、行数、权限样本到 stdout | 否 |
| `compare-models.mts` | `seq.models.rawAttributes` 与真实库逐列比对（含类型） | 否 |
| `backup-permissions.mts` | 全量备份 permissions / role_permissions 到 `.log/` | 否 |
| `verify-bootstrap.mts` | 只跑 `initDatabase()`（不启 Koa、不触发爬虫/LLM），验证启动链与迁移记录保留 | 仅启动链自身的基础数据 seed |
| `pick-probe.mts` | 只读挑选可用于重匹配的 share 探针（查 tmdb 来源 / 锁定 / 有边） | 否 |
| `e2e-rematch.mts` | P3 批量重匹配端到端：自建受控探针 + mock TMDB provider，真走 rebindWithMask 事务写回，断言 6 项并零残留清理 | 仅临时探针行与审计/回执行，finally 精确删除 |
| `diag-probe.mts` / `restore-probe.mts` | 首轮探针（选到误绑样本）的诊断与一次性还原，保留作排查留痕 | restore 一次性修复，勿重复执行 |

运行目录统一为 `backend/apps/crossPlatformBackend`，别名脚本需带 `--tsconfig tsconfig.json`。

`e2e-rematch.mts` 可重复运行、零外部调用（不启 Koa / 不调 LLM / 不调 TMDB），每次自建随机探针并在
`finally` 精确清理 share / share_item / share_item_map / app_log / userMessage，全局残留扫描为 0。
执行后重点看 `.log/e2e-rematch.log` 的 6 项断言。

产物留痕在 `.log/`：
- `db-schema-audit-before.json` / `db-schema-audit-after.json`
- `db-model-compare-before.json` / `db-model-compare-after.json`
- `permissions-before-alignment.json` / `role-permissions-before-alignment.json`
- `db-migration-run.log` / `db-migration-run2.log` / `db-migration-rerun.log` / `db-bootstrap-verify.log`
- `e2e-rematch.log` / `e2e-rematch-rerun.log`

迁移执行器落地后，日常只用 `pnpm adminBackend:migrate` / `:status`；本目录脚本用于复核与回归。
