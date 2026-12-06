# 本地库 Schema 迁移改动记录

> 日期：2026-12-06
> 作者：WorkBuddy
> 关联方案：[本地库Schema迁移专项方案.md](本地库Schema迁移专项方案.md)
> 状态：已实施

## 1. 背景

作品卡重匹配 P3 端到端验证连续被本地库 schema 落后阻断。根因不是某次迁移失败，而是项目没有迁移执行器与执行记录表，22 个手写迁移靠人工执行。本次一次性补齐缺口并建立执行器，防止复发。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/apps/crossPlatformBackend/src/migrations/types.ts` | 新增 | 迁移契约：phase / legacy / MigrationRecord / RunSummary |
| `backend/apps/crossPlatformBackend/src/migrations/manifest.ts` | 新增 | 23 条迁移显式清单、legacy 白名单、记录表名 |
| `backend/apps/crossPlatformBackend/src/migrations/runner.ts` | 新增 | 执行器：基线登记、checksum 防篡改、pre/post 分阶段、回滚 |
| `backend/apps/crossPlatformBackend/src/migrations/cli.ts` | 新增 | CLI：migrate / status / dry-run / down / 生产保护 |
| `backend/apps/crossPlatformBackend/src/migrations/2026-12-06-001-schema-alignment.ts` | 新增 | 一次性对齐迁移（权限映射 + 5 类列/类型修正） |
| `backend/apps/crossPlatformBackend/src/utils/database-check.ts` | 修改 | 启动链接入 pre → sync → post；迁移记录表加入孤儿清理保护名单 |
| `backend/apps/crossPlatformBackend/package.json` | 修改 | 新增 `adminBackend:migrate` / `:status` 脚本键 |
| 5 个历史迁移文件（11-11-001、11-12-001/002/003、11-19-001） | 修改 | 移除硬编码 `Z:\` 盘符，改为 `process.cwd()` |
| `backend/.test/crossPlatformBackend/unit/migrations/*.test.ts` | 新增 | 清单哨兵 / 执行器行为 / 权限映射纯函数，共 13 例 |
| `.temp/db-migration-audit/*.mts` | 新增 | 只读审计、类型比对、权限备份、启动链验证脚本 |
| `backend/apps/crossPlatformBackend/README.md` | 修改 | 补数据库迁移命令与执行器说明 |

## 3. 关键代码位置

### 3.1 启动时序

- 文件：[database-check.ts](file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/utils/database-check.ts)
- 改动前：连接检查 → `sync()` → 孤儿表清理 → 基础数据
- 改动后：连接检查 → `runMigrations(pre)` → `sync()` → `runMigrations(post)` → 孤儿表清理 → 基础数据
- 原因：`sync()` 会为已存在表按模型建索引，索引列缺失时直接中断启动（本次 P3 验证正是卡在这里）。

### 3.2 历史基线策略

- 文件：[runner.ts](file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/migrations/runner.ts)
- `legacy: true` 条目首次运行只写 `schema_migrations` 记录，不调用 `up`。
- 原因：`2026-07-17-001-share.ts` 直接 `createTable`，重放会炸存量库。

### 3.3 权限映射

- 文件：[2026-12-06-001-schema-alignment.ts](file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/migrations/2026-12-06-001-schema-alignment.ts)
- `name → code`、`displayName → name`、`resource → module`、`menu/button/api → 1/3/4`；随后删除 `displayName/action/parentId/resource/sort`（其中 `displayName`/`action` 为 NOT NULL 无默认值，会阻断新权限码入库）。
- 唯一索引前显式校验 `code` 重复；48 行旧数据零冲突。

## 4. 改动作用

1. **本地库全量对齐**：18 处方案缺口 + 5 处类型/结构缺口全部消除，模型比对无 missing column。
2. **防复发**：所有迁移有执行记录与 checksum；新迁移漏登记/改顺序/改已执行文件都会被单测或启动阻断。
3. **权限体系恢复可用**：旧授权关系保留，新权限码可正常 upsert。
4. **扩展点**：新增迁移只需"建文件 + 登记清单"，pre/post 二选一，无需改执行器。

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| 受管迁移在服务启动时自动执行 | P1 | 生产部署时 `2026-12-06-001` 会自动跑 | 迁移全幂等；生产确需手工执行须带 `--allow-prod`；执行前 `.log/` 有权限数据备份 |
| 权限数据不可逆映射 | P1 | 48 行 `name` 列语义从权限码变为显示名 | 迁移前全量备份 `.log/permissions-before-alignment.json`；保留 down 回滚 |
| `share` 28k 行状态回填 | P2 | 一次性 UPDATE 锁表 | 本地库已执行完成；生产若字段已存在则跳过回填 |
| 孤儿表保护失效 | P1 | `schema_migrations` 被删 → 记录清零 → legacy 重复登记 | `keepList.push(MIGRATION_TABLE)` + 单测哨兵 + 启动链验证 23→23 |

## 6. 验证方式

- [x] `pnpm adminBackend:typecheck` 全绿
- [x] `pnpm adminBackend:migrate -- --dry-run` 计划正确（20 基线 + 1 pre + 2 post）
- [x] `pnpm adminBackend:migrate` 成功；重跑 23 条全跳过
- [x] `pnpm adminBackend:migrate:status` 23 条记录
- [x] `initDatabase()` 真跑通过，迁移记录 23 → 23
- [x] 新权限码插入探针通过（事务回滚，残留 0 行）
- [x] 模型比对 `missing columns: []`
- [x] 迁移单测 13/13（清单 4 / 执行器 6 / 映射 3）
- [ ] 全量单测 695/705：10 个既有失败（6 个 no-network 守卫 + 4 个 cron/seo/页面码断言），本次源码零改动，未在本任务中处理

## 7. 备注

- 未做付费 LLM 实调；P3 业务逻辑仍以既有 14 条单测为准。
- `.log/` 产物包含数据库结构/数据快照，属本地运维留痕，不纳入代码逻辑。
- 后续若需回滚，执行 `pnpm adminBackend:migrate -- --down 2026-12-06-001-schema-alignment`（仅限本地调试）。
