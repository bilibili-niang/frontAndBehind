# 后端 ORM 迁移重构需求

> 日期：2026-06-17
> 作者：
> 状态：评审中

## 1. 背景

`fileManagerServer` 后端的数据访问层当前处于**重构中途的半成品状态**，导致 `pnpm fileManagerBackend:dev` 启动失败（`Cannot access ... before initialization` / `TypeError: ... is not a function`）。具体病灶：

- 提交 `3130d84` 重构了 `@behind/common`（路径为 `backend/packages/shared/`，目录名 `shared` 但 `package.json` 的 `name` 是 `@behind/common`，pnpm filter 走 name 匹配），**删除**了 `mysql/index.ts`、`mysql/operator.ts`、`mysql/pool.ts`、`mysql/schema.ts`、`mysql/types.ts`，改用 `repository.ts`（一个 `BaseSequelizeRepository` ORM 基类）。
- 删除的同时，**未同步更新调用方**：实际有 **6 个文件**仍 import 已删除的 `createMySqlPool / getMySqlPool / closeMySqlPool / dbQuery / dbQueryOne / dbExecute / ensureMySqlDatabaseExists`：
  - `services/databaseInit.ts:16-17`（`createMySqlPool`, `ensureMySqlDatabaseExists`）
  - `services/configService.ts:4-5`（`createMySqlPool`, `closeMySqlPool`）
  - `services/databaseService.ts:10-13`（4 个全部）
  - `repository/favoriteRepository.ts:1`（`dbQuery`, `dbExecute`）
  - `repository/notificationRepository.ts:1`（`dbQuery`, `dbQueryOne`, `dbExecute`）
  - `repository/statsRepository.ts:1`（`dbQueryOne`, `dbExecute`）
  - 另有 `repository/sequelize/base.repository.ts` 等 5 个文件 `from '@behind/common'`，但只 import 合法的 `normalizePaginationQuery` 等分页工具，不受影响。
- `fileManagerServer/src/types/globals.d.ts:5-53` 用 `declare module '@behind/common'` 给已删除函数**补全类型声明**——**这个 declare module 是必要的**（`databaseService.ts:10-13` 等文件的 import 依赖它，否则 TS 编译失败），不是"虚假类型"。重构后该声明应**逐步收敛**：随调用方迁移到 `Sequelize` API 而移除对应函数声明。
- `fileManagerServer/src/services/databaseService.ts` 2578 行，**双分支结构**：
  - **MySQL 分支**（`useMySql = true` 时走）：用 `dbQuery / dbQueryOne / dbExecute`（line 11-13 从 `@behind/common` import），共 **75 处调用**
  - **SQLite 分支**（`useMySql = false` 时走）：用 `this.db.exec / this.db.run`（sql.js 实例原生方法），共 **60+ 处调用**
  - **两个分支互斥**（每个方法内 if/else 二选一），合计 **约 135 处 SQL 字符串**
  - 是项目最大单文件。
- `fileManagerServer/src/services/databaseService.ts:30` `useMySql = true` 硬编码，SQLite 分支是死代码；`databaseService.ts` 从 line 2372 开始至文件末（约 200 行）是 SQLite 分支实现（`initSqlJs` + sql.js 兜底），无任何外部调用方（`mysqlCompatDb.ts` 也是同样状态：定义 `MySqlCompatDb` 类但 0 import）。
- 仓库内已经存在**两套 Repository 并存 + 三层服务半迁移**：
  - 新式（基于 sequelize-typescript）：`repository/sequelize/` 下 **25 个文件**（22 个具体 Repository + 1 个 `base.repository` 基类 + 2 个类型 `PaginatedResult/PaginationParams`），完整名单见 §13
  - 老式（手写 SQL + `DatabaseService`）：`repository/` 根目录下 10 个文件，**按调用 DatabaseService 方式分两类**：
    - A 类（用 `dbQuery/dbExecute`，3 个）：`favoriteRepository.ts`、`notificationRepository.ts`、`statsRepository.ts`
    - B 类（用 `new DatabaseService()`，7 个）：`apiDocRepository.ts`、`appConfigRepository.ts`、`debugLogRepository.ts`、`excludeRuleRepository.ts`、`mockRouteRepository.ts`、`searchHistoryRepository.ts`、`toolsRepository.ts`
  - 半迁移的新 Service：`services/appConfigService.ts`、`services/toolsService.ts`、`services/apiDocsMockService.ts`、`services/notificationService.ts` 已用 ORM，但 `controller/notifications/index.ts:7` **仍 import 老式 `FavoriteRepository`**（最隐蔽的"半迁移"）
  - 孤儿老式 Service：`services/appConfig/index.ts`（`AppConfigDomainService`）和 `services/tools/index.ts`（`ToolsDomainService`）**没人 import**，但仍引用老式 `AppConfigRepository` / `ToolsRepository`
- `DatabaseService` 当前**唯一的直接 `new` 调用方**是 `controller/koa._deprecated_/CompatibilityKoaController.ts:31`（`private db = new DatabaseService()`）；其他位置都是通过 10 个老式 Repository 间接触达。

**老式 vs 新式 Repository 关系表**（基于 `git grep` 验证）：

| 老式 Repository（`repository/` 根目录） | 新式 Repository（`repository/sequelize/`） | 双胞胎？ | 状态 |
|------|------|------|------|
| `apiDocRepository.ts` | `apiDoc.repository.ts` | 是 | 新式已存在，老式可删 |
| `appConfigRepository.ts` | `appConfig.repository.ts` 等 | 是 | 仍被 `services/appConfig/index.ts` + `_deprecated_/AppConfigController.ts:36` 引用，需先迁 |
| `debugLogRepository.ts` | `debugLog.repository.ts` | 是 | 老式 0 import，可删 |
| `excludeRuleRepository.ts` | `excludeRule.repository.ts` | 是 | 老式 0 import，可删 |
| `favoriteRepository.ts` | `fileFavorite.repository.ts` | 是 | 被 `controller/notifications/index.ts:7` + `_deprecated_/CompatibilityKoaController.ts:19` 引用，需先迁 |
| `mockRouteRepository.ts` | `mockRoute.repository.ts` | 是 | 老式 0 import，可删 |
| `notificationRepository.ts` | `notificationMessage.repository.ts` | 是 | 老式 0 import，可删 |
| `searchHistoryRepository.ts` | `searchHistory.repository.ts` | 是 | 老式 0 import，可删 |
| `statsRepository.ts` | （无对应） | 否 | 仍被 `_deprecated_/AppConfigController.ts:7, 299, 308` 引用，需迁 |
| `toolsRepository.ts` | （无对应） | 否 | 仅被孤儿 `services/tools/index.ts` 引用，可一并删 |
| `devErrorLogRepository.ts` | `devErrorLog.repository.ts` | 否 | 老式文件不存在，新式独占 |

业务痛点：
- TypeScript 编译通过但运行崩溃，定位时间成本高
- SQL 散落在 Service / Repository 两层，类型安全为 0
- `DatabaseService` 单类 2578 行，新人无从下手
- 维护两套 Repository，bug 修复要改两处
- `useSearchTable` 列表接口仍依赖"分页协议"硬约束，散落的 SQL 容易破坏 `records/total/current/size` 结构

## 2. 目标

| 目标 | 衡量指标 |
|------|---------|
| 后端可启动 | `pnpm fileManagerBackend:dev` 启动后 `GET /api/health` 返回 200 |
| 数据层统一 | 所有数据访问走 `sequelize-typescript` ORM，不再使用 `mysql2` 工具层（除 `ensureMySqlDatabaseExists` 薄壳） |
| 消除双胞胎 | `repository/` 根目录老式 Repository 文件清零 |
| 拆解上帝类 | `databaseService.ts` 从 2578 行降至 0（被拆解或废弃） |
| 移除虚假类型 | `types/globals.d.ts` 中 `@behind/common` 的虚假声明清零 |
| 行为兼容 | 前端 `fileManagerFront:dev` + 后端联调所有现有功能不退化 |

## 3. 范围

### 包含

- `@behind/common` 移除 `createMySqlPool / getMySqlPool / closeMySqlPool / query / queryOne / execute / runMigrations`，**保留** `ensureMySqlDatabaseExists`（用 `mysql2/promise` 实现的最薄壳，原因是 sequelize 不能 `CREATE DATABASE`）。
- 迁移 4 个仍被使用的老式 Repository 到 `repository/sequelize/` 范式：`appConfigRepository`（已被 `appConfigService` 覆盖，迁 controller）、`favoriteRepository`（切到 `fileFavoriteSequelizeRepo`）、`statsRepository`（迁入 `appConfigService` 或新 `statsService`）、`_deprecated_/CompatibilityKoaController` 中的 `DatabaseService` 调用（按域拆到对应新 Service）。
- 拆解 `databaseService.ts` 2578 行：按业务域将公开方法分流到现有新 Service（`appConfigService`/`toolsService`/`apiDocsMockService`/`notificationService`）和待建新 Service（`fileIndexService`/`fileContentSearchService`/`fileShareService`/`historyService`/`fileService`），分完删整个文件。
- 改造 `configService.ts` 测试连接逻辑，改用 `Sequelize.authenticate()` 替代 `createMySqlPool + query('SELECT 1')`。
- 改造 `databaseInit.ts`：移除 `createMySqlPool`，只保留 `ensureMySqlDatabaseExists` + `initSequelize()`。
- 删除 `services/mysqlCompatDb.ts`（已验证 0 import）。
- 删除 `utils/sqljs.ts`（`createSqlJsConfig` 仅被 `databaseService.ts:4` 引用，DatabaseService 删除后无人用）。
- 清理 `types/globals.d.ts`：移除 `declare module '@behind/common'` 块中已删除函数的声明（含 `createMySqlPool` / `getMySqlPool` / `closeMySqlPool` / `query` / `queryOne` / `execute` / `runMigrations`），仅保留 `ensureMySqlDatabaseExists` 的类型；保留对 `ws` / `mammoth` / `sql.js` / `@koa/cors` 等第三方模块的 `declare module`（但 `sql.js` 可一并移除）。
- 清理 `repository/sequelize/file.repository.ts:397-421` 中 `getCountsByCategory` 内的内联 SQL：改用 `sequelize.query(..., { type: QueryTypes.SELECT })`（这是 ORM 路径下的**唯一逃生口**，用于 `CASE WHEN` 类聚合查询，符合"全部用 ORM"目标——ORM 不只指 Model API，也包含 `sequelize.query`）。
- 删除 `services/databaseService.ts` 中 line 2372 至文件末的 SQLite 死代码（约 200 行）。
- 删除孤儿老式 Service：`services/appConfig/index.ts`（`AppConfigDomainService`）和 `services/tools/index.ts`（`ToolsDomainService`）及其对应的 `appConfigRepository.ts` / `toolsRepository.ts` 老式 Repository（这两组无新式 Sequelize 对应，但 `appConfigRepository` 仍被 `_deprecated_/AppConfigController.ts:36` 引用，需先把 controller 切到 `appConfigService`）。
- 清理 `repository/` 根目录所有老式 Repository 文件（10 个），按"双胞胎/孤儿"两类处理：8 个有 Sequelize 对应版本的直接删；`statsRepository` 迁入新位置后删；`toolsRepository` 走孤儿 Service 一并删。

### 不包含

- Schema 模型（`schema/*.ts`）本身不动
- 控制器层、业务逻辑、`useSearchTable` 接口响应结构
- 前端任何代码
- 引入第三方 ORM 工具（如 TypeORM、Prisma）
- 引入数据库迁移工具（如 Umzug、Sequelize Migrations）
- SQLite 双数据库支持（`useMySql` 硬编码为 true，SQLite 路径为死代码，直接删）
- 性能优化（N+1、缓存、连接池参数调优）
- 跨包（`crossPlatformBackend`）的 `@behind/common` 依赖更新（已 grep 验证无 `dbQuery / dbExecute / createMySqlPool` 调用，无需调整）

### 后续（未来版本可能扩展）

- 引入 `umzug` 做 schema 迁移
- 把 `search-table` 接口的 `current/size` 改名为 `page/pageSize`（已记录在 `skills/backend-response-contract`）
- 拆 `fileIndexer.ts` / `contentIndexer.ts` 共用底层
- 提取更细分的 `BaseRepository`（如 `BaseFileRepository`、`BaseHistoryRepository`）

## 4. 用户故事

```
作为 后端开发者
我想要 所有数据访问统一走 sequelize-typescript ORM
以便 消除 SQL 字符串拼接,提升类型安全,降低维护成本

作为 后端开发者
我想要 @behind/common 不再导出 mysql2 工具函数
以便 公共包职责清晰,不与 ORM 重叠

作为 后端开发者
我想要 repository/ 根目录不再有老式 Repository
以便 新人不会在两种范式之间选择困难

作为 后端开发者
我想要 databaseService.ts 被拆解
以便 上帝类消失,职责单一可测

作为 fileManager 本地开发者
我想要 pnpm fileManagerBackend:dev 启动后 /api/health 返回 200
以便 本地能跑通 fileManager 端到端流程

作为 前端开发者
我想要 后端接口的响应结构与字段命名保持不变
以便 无需改动任何前端代码,前端 list/分页/字段映射可零成本继续工作
```

## 5. UI/UX

不涉及（纯后端重构，无界面变化）。

## 6. API 契约

不涉及（接口行为不变）。

但需保留：
- 列表接口响应结构 `{ code, success, msg, data: { records, total, current, size } }` 强约束（见 `skills/backend-response-contract`）。
- 字段命名规范：DB 列名 `snake_case`、TypeScript 属性 `camelCase`、JSON 响应 `camelCase`。

## 7. 数据模型

不涉及（`schema/*.ts` 已存在且经过 `3130d84` 重构验证）。

注意：
- 所有表已声明 `deleted_at` 列（paranoid 软删除要求），`databaseInit.ts:131-155` 的列补建逻辑可保留作为冷启动补救。
- `idx_files_path_name`、`idx_files_path`、`idx_access_history_path`、`idx_dev_error_logs_url` 四个前缀索引在 `databaseInit.ts:159-199` 维护，重构后保留。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| MySQL 服务未启动 | `startServer()` 启动失败，日志输出 `[Koa] 启动失败: connect ECONNREFUSED ...`，进程退出码 1 |
| 数据库不存在 | `ensureMySqlDatabaseExists` 自动 `CREATE DATABASE IF NOT EXISTS` |
| `seq.sync()` 报错 | 日志输出 `Database schema sync failed: ...`，进程退出 |
| 老数据 schema 缺 `deleted_at` 列 | 走 `databaseInit.ts:131-155` 的 addColumn 补救逻辑（数组定义 131-137，for 循环 138-155） |
| 启动顺序 | `ensureDatabase` → `initSequelize` → `authenticate` → `sync` → `initializeDatabase`（顺序敏感） |
| 事务边界 | 当前代码无显式事务，迁移后保留现状（不引入事务改造） |
| 模型与表 schema 不一致 | `sync({ alter: true })` 会在启动时尝试同步，差异过大时启动失败 |

## 9. 风险

| 类型 | 风险 | 应对方案 |
|------|------|---------|
| 技术 | `databaseService.ts` 2578 行拆解可能引入回归 | 按域拆分（参考已完成的 `appConfigService` / `toolsService` / `apiDocsMockService` / `notificationService` 4 个新 Service 范式），逐个 controller 切换后删 `DatabaseService` 对应方法；不做并行双写（2558 行上帝类双写成本不可接受） |
| 业务 | 字段映射差异（DB `snake_case` ↔ TS `camelCase`）导致前端拿到 undefined | 沿用现有 `file.repository.ts` 的映射范式（`created_time` → `createdTime`），加单元测试覆盖 |
| 兼容性 | `createMySqlPool` 在多池场景下被外部依赖 | 已 `git grep -rn` 全 `backend/` 确认仅 `fileManagerServer` 内部使用，无跨包依赖 |
| 兼容性 | `.env` 中未使用字段：`DATABASE_URL`（与 `FM_DB_*` 字段不统一，代码未读）、`PROJECT_NAME`（代码未读）；`FM_DB_NAME=fileManager` 与 `DATABASE_URL` 中的 `superutils_file_manager` 不一致 | 文档说明不删 `.env` 字段（用户私有配置），代码侧忽略；不影响本次重构 |
| 性能 | ORM N+1 查询 | 显式使用 `include` / `attributes`；不做深度优化 |
| 安全 | SQL 注入 | ORM 参数化查询已天然防御；保留 `mysql2` 驱动但仅限 `ensureMySqlDatabaseExists` 一处 |
| 数据 | `sync({ alter: true })` 改 schema 丢数据 | 文档标注"生产部署前请备份数据库"；不改 sync 配置 |
| 依赖 | `mysql2` 仍需保留 | `backend/package.json:61` `mysql2: ^3.12.0` 保留（`ensureMySqlDatabaseExists` 依赖）；不引入新依赖 |
| 维护 | 复杂聚合查询（如 `getCountsByCategory` 的 `CASE WHEN`）无法用 Model API 表达 | 允许使用 `sequelize.query(..., { type: QueryTypes.SELECT })` 作为 ORM 路径下的**唯一逃生口**；不放宽为任意 raw SQL |

## 10. 验收标准

- [ ] `pnpm fileManagerBackend:dev` 启动后 `GET http://localhost:30999/api/health` 返回 200
- [ ] `pnpm fileManagerFront:dev` + `fileManagerBackend:dev` 联调通过：文件搜索、文件索引、收藏、通知、上传、API 文档、计算器、二维码、倒计时、Mock 路由、设置、统计等所有现有功能不退化
- [ ] `backend/packages/shared/src/index.ts` 不再 export `createMySqlPool / getMySqlPool / closeMySqlPool / query / queryOne / execute / runMigrations` 等 mysql2 工具
- [ ] `backend/packages/shared/src/index.ts` 仍 export `ensureMySqlDatabaseExists`（基于 `mysql2/promise`）
- [ ] `fileManagerServer/src/repository/` 根目录老式 Repository 文件全部清零
- [ ] `fileManagerServer/src/services/databaseService.ts` 文件被删除
- [ ] `fileManagerServer/src/services/mysqlCompatDb.ts` 文件被删除
- [ ] `fileManagerServer/src/types/globals.d.ts` 中 `declare module '@behind/common'` 块内被删除的函数声明清零
- [ ] `backend/apps/fileManagerServer` 目录 `grep -r "dbQuery\|dbQueryOne\|dbExecute\|createMySqlPool" src/` 无任何匹配
- [ ] `cd backend && pnpm typecheck` 通过
- [ ] `cd backend/apps/fileManagerServer && pnpm fileManagerBackend:typecheck` 通过
- [ ] `cd backend/apps/fileManagerServer && pnpm fileManagerBackend:test:api` 通过
- [ ] `pnpm api:test:all` 全部 API 冒烟测试通过（**无新增失败**，允许预先存在的失败项原样保留）

## 11. 推荐实施阶段（仅供后续 PR 拆分参考，本次不写代码）

> 本节不属于需求文档主体，是给后续编码者的**实施路径建议**，避免一次性大改。
>
> 策略：参考 `services/appConfigService.ts` / `toolsService.ts` / `apiDocsMockService.ts` / `notificationService.ts` 这 4 个**已完成的新 Service 范式**，按业务域拆分。每个 P 阶段对应一个 commit，便于回滚。

| 阶段 | 范围 | 验证点 |
|------|------|--------|
| P0 | `@behind/common` 中**新增** `ensureMySqlDatabaseExists` 函数（基于 `mysql2/promise` 直接调 `CREATE DATABASE IF NOT EXISTS ${dbConfig.database}`）并正常 export；`types/globals.d.ts:5-53` 的 `declare module '@behind/common'` 块**仍保留作为兼容层**（因 `databaseService.ts:10-13` 等调用方尚未迁移），但仅保留 `ensureMySqlDatabaseExists` 一项 declare（其他 `createMySqlPool/getMySqlPool/closeMySqlPool/query/queryOne/execute` 暂时保留供 `databaseService.ts` 等 6 个调用方使用，**留待 P3-P5 阶段随调用方迁移逐步移除**） | `pnpm typecheck` 通过 |
| P1 | `databaseInit.ts` 移除 `createMySqlPool`（line 122 改为不调用），只保留 `ensureMySqlDatabaseExists` + `initSequelize()` | 后端能启动到 `seq.authenticate()` 阶段 |
| P2 | `configService.ts` 测试连接改用 `Sequelize.authenticate()` 替代 `createMySqlPool + query('SELECT 1')` | `pnpm typecheck` 通过 |
| P3 | **删除 6 个孤儿老式 Repository**（0 import，可直接删）：`apiDocRepository.ts`、`debugLogRepository.ts`、`excludeRuleRepository.ts`、`mockRouteRepository.ts`、`notificationRepository.ts`、`searchHistoryRepository.ts`；删除孤儿老式 Service：`services/appConfig/index.ts`、`services/tools/index.ts`；删除 `toolsRepository.ts`（仅被 `services/tools/index.ts` 引用） | `git grep "from '../../repository/apiDocRepository'\|from '../../repository/debugLogRepository'\|from '../../repository/excludeRuleRepository'\|from '../../repository/mockRouteRepository'\|from '../../repository/notificationRepository'\|from '../../repository/searchHistoryRepository'\|from '../../repository/toolsRepository'"` 全部 0 匹配 |
| P4 | **迁移 3 个仍被使用的老式 Repository**：① `favoriteRepository`（`controller/notifications/index.ts:7` + `_deprecated_/CompatibilityKoaController.ts:19` 改为 `fileFavoriteSequelizeRepo`，参照 `repository/sequelize/fileFavorite.repository.ts`）；② `statsRepository`（`_deprecated_/AppConfigController.ts:7, 299, 308` 改用 `fileSequelizeRepo` 等组合实现，或新建 `statsService`）；③ `appConfigRepository`（`_deprecated_/AppConfigController.ts:36` 改为 `appConfigService`） | `git grep "from '../../repository/favoriteRepository'\|from '../../repository/statsRepository'\|from '../../repository/appConfigRepository'"` 全部 0 匹配 |
| P5 | **按业务域拆解 `databaseService.ts` 2578 行**（按 §13 表中 65 个方法按域分布）：① **删除 SQLite 分支**：`databaseService.ts:2372-2578`（约 200 行）+ 移除 `useMySql` 字段 + 移除 `this.db.exec/this.db.run` 全部调用 + 移除 `initSqlJs`/`sql.js` 依赖 + 删 `utils/sqljs.ts` + 删 `services/mysqlCompatDb.ts`；② **按域拆 MySQL 分支**：先 grep 出 `databaseService` 全部公开方法与对应 `controller/koa._deprecated_/CompatibilityKoaController.ts` 的调用点；按域分流到现有 4 个新 Service（`appConfigService`/`toolsService`/`apiDocsMockService`/`notificationService`）+ 待建新 Service（`fileIndexService`/`fileContentSearchService`/`fileShareService`/`historyService`/`fileService`） | `pnpm typecheck` + `pnpm test:api` 通过 |
| P6 | 清理 `repository/sequelize/base.repository.ts` 中对 `@behind/common` 的依赖对齐、`types/globals.d.ts` 移除 `sql.js` 的 `declare module`；全量回归 | `pnpm api:test:all` + `fileManagerFront:dev` + `fileManagerBackend:dev` 联调 |

**前置准备**（P-1，开工前必做）：
- `git grep -rn "createMySqlPool\|getMySqlPool\|closeMySqlPool\|dbQuery\|dbQueryOne\|dbExecute" backend/` 完整列出调用点
- 确认 `repository/sequelize/` 下 21 个新 Repository 的方法覆盖范围，识别 `databaseService.ts` 中"尚无新 Service 承接"的方法
- 给 `databaseService.ts` 每个公开方法打 `@deprecated` 注释（标好目标新 Service）

## 12. 参考

- `skills/backend-service-dev/SKILL.md` — Service 层规范
- `skills/backend-controller-dev/SKILL.md` — Controller 层规范
- `skills/backend-response-contract/SKILL.md` — 响应契约
- `skills/requirement-review/SKILL.md` — 需求审查清单
- `backend/packages/shared/src/repository.ts` — 目标 ORM 基类
- `backend/apps/fileManagerServer/src/repository/sequelize/file.repository.ts` — Repository 范式
- `backend/apps/fileManagerServer/src/services/appConfigService.ts` — Service 范式（已迁完的 app-config 域，windowState/fileOpenConfig/debugLog/devErrorLog 全部走 Sequelize）
- `backend/apps/fileManagerServer/src/services/toolsService.ts` — Service 范式（已迁完的 tools 域，calculatorHistory/qrcodeConfig/countdown/recycleBinConfig/excludeRule 全部走 Sequelize）
- `backend/apps/fileManagerServer/src/services/apiDocsMockService.ts` — Service 范式（已迁完的 api-docs-mock 域）
- `backend/apps/fileManagerServer/src/services/notificationService.ts` — Service 范式（已迁完的 notification 域）
- `backend/apps/fileManagerServer/src/services/databaseService.ts` — 现状（要拆解的 2578 行上帝类）
- `backend/apps/fileManagerServer/src/types/globals.d.ts:5-53` — 虚假类型声明（要清掉的）
- git 提交 `3130d84` — 引发本次重构的根提交

## 13. 基线参考表（P-1 阶段必读）

### 13.1 `repository/sequelize/` 25 个新 Repository 完整名单

| # | Repository | Schema | 域 |
|---|-----------|--------|---|
| 1 | `apiDocSequelizeRepo` | `apiDoc` | api-docs-mock |
| 2 | `appConfigSequelizeRepo` | `appConfig` | app-config |
| 3 | `calculatorHistorySequelizeRepo` | `calculatorHistory` | tools |
| 4 | `countdownSequelizeRepo` | `countdown` | tools |
| 5 | `debugLogSequelizeRepo` | `debugLog` | tools |
| 6 | `devErrorLogSequelizeRepo` | `devErrorLog` | tools |
| 7 | `excludeRuleSequelizeRepo` | `indexExcludeRule` | tools |
| 8 | `fileSequelizeRepo` | `file` | file-index |
| 9 | `fileAccessHistorySequelizeRepo` | `fileAccessHistory` | history |
| 10 | `fileContentSequelizeRepo` | `fileContent` | file-content-search |
| 11 | `fileFavoriteSequelizeRepo` | `fileFavorite` | notification |
| 12 | `fileOpenConfigSequelizeRepo` | `fileOpenConfig` | file-open-config |
| 13 | `fileShareSequelizeRepo` | `fileShare` | file-share |
| 14 | `fileThumbnailRepo` | `fileThumbnail` | file-index |
| 15 | `mockRouteSequelizeRepo` | `mockRoute` | api-docs-mock |
| 16 | `notificationMessageSequelizeRepo` | `notificationMessage` | notification |
| 17 | `qrcodeConfigSequelizeRepo` | `qrcodeConfig` | tools |
| 18 | `qrcodeHistorySequelizeRepo` | `qrcodeHistory` | tools |
| 19 | `recycleBinConfigSequelizeRepo` | `recycleBinConfig` | tools |
| 20 | `searchHistorySequelizeRepo` | `searchHistory` | history |
| 21 | `uploadStatusSequelizeRepo` | `uploadStatus` | file-share |
| 22 | `windowStateSequelizeRepo` | `windowState` | app-config |
| 23 | `BaseSequelizeRepository` (基类) | — | 通用 |
| 24 | `PaginatedResult` (类型) | — | 通用 |
| 25 | `PaginationParams` (类型) | — | 通用 |

### 13.2 `DatabaseService` 65 个公开方法按域分类表

> 注：`saveSearchHistory` 在 `databaseService.ts` 中出现 2 次（line 595、line 977，疑似重复 bug，P-1 阶段需标注）

| 域 | 方法数 | 方法名 |
|---|--------|--------|
| file-index | 7 | `searchFiles`, `addFile`, `updateFile`, `getAllFilePaths`, `deleteFile`, `getFilesByCategory`, `getDirectorySuggestions` |
| file-content-search | 5 | `hasContentIndex`, `saveFileContent`, `searchFileContent`, `getContentIndexStats`, `getSearchSuggestions` |
| history | 4 | `saveSearchHistory`(×2), `getSearchHistory`, `deleteSearchHistory`, `clearSearchHistory` |
| tools/exclude-rules | 5 | `getEnabledExcludeRules`, `getExcludeRules`, `addExcludeRule`, `updateExcludeRule`, `deleteExcludeRule` |
| tools/debug-logs | 3 | `addDebugLog`, `getDebugLogs`, `clearDebugLogs` |
| tools/dev-error-logs | 3 | `addDevErrorLog`, `getDevErrorLogs`, `clearDevErrorLogs` |
| tools/calculator-history | 4 | `getCalculatorHistory`, `addCalculatorHistory`, `deleteCalculatorHistory`, `clearCalculatorHistory` |
| tools/qrcode-history | 4 | `getQrcodeHistory`, `addQrcodeHistory`, `deleteQrcodeHistory`, `clearQrcodeHistory` |
| tools/qrcode-config | 2 | `getQrcodeConfig`, `saveQrcodeConfig` |
| tools/countdown | 4 | `getCountdowns`, `addCountdown`, `updateCountdown`, `deleteCountdown` |
| api-docs-mock | 9 | `getApiDocs`, `getApiDocById`, `addApiDoc`, `updateApiDoc`, `deleteApiDoc`, `getMockRoutes`, `addMockRoute`, `deleteMockRoute`, `updateMockRoute` |
| app-config | 4 | `getWindowState`, `saveWindowState`, `saveAppConfigByKey`, `deleteAppConfigByKey` |
| file-open-config | 4 | `getFileOpenConfigs`, `getFileOpenConfig`, `saveFileOpenConfig`, `deleteFileOpenConfig` |
| 杂项（无对应 Repository） | 6 | `ready`, `getDb`, `getFileCounts`, `clearAllData`, `getCountdowns`(重复), `getContentIndexStats`(已归 file-content-search) |

**新 Service 承接关系**（P-1 阶段识别）：
- **已承接**（新 Service 存在且 controller 已切换）：app-config 域（4 方法 → `appConfigService`）、tools 域（25 方法 → `toolsService`）、api-docs-mock 域（9 方法 → `apiDocsMockService`）、notification 域（待 `notificationService` 接收 `FavoriteRepository` 调用方）
- **待承接**（新 Service 待建）：file-index 域（7 方法 → `fileIndexService`）、file-content-search 域（5 方法 → `fileContentSearchService`）、history 域（4 方法 → `historyService`）、file-share 域（隐含在 uploadStatus / fileShare）、file-open-config 域（4 方法 → 需新建或并入 `appConfigService`）
- **杂项**：`getDb`/`ready` 可删（启动时已通过 `initSequelize` 接管）；`getFileCounts` 可迁入 `fileIndexService`；`clearAllData` 可迁入 `appConfigService`（业务上属于配置域"清空"）

### 13.3 `controller/koa._deprecated_/` 目录策略

> P5 阶段是处理该目录的关键阶段。目录内 2 个 controller 需逐个迁移 `DatabaseService`/`老式 Repository` 引用：
> - `CompatibilityKoaController.ts:13, 31` — `import { DatabaseService }` + `private db = new DatabaseService()`，**`DatabaseService` 唯一直接调用方**
> - `FileIndexController.ts` — `import { AppConfigRepository } from '../../repository/appConfigRepository'`（按业务域拆分）
>
> 处理策略：
> 1. P5 阶段：按域拆分到对应新 Service（`appConfigService` / 待建 `fileIndexService` 等），保持 controller 类名与路由不变
> 2. 拆分完成后 P6 阶段：`git grep "new DatabaseService\|from '../../repository/" controller/koa._deprecated_/` 应 0 匹配
> 3. 目录去留：若仅作为兼容壳无新功能，可与 P6 一起删除；若有持续维护的兼容需求则保留
> 4. **不重命名 controller**：保持路由与前端期望一致
