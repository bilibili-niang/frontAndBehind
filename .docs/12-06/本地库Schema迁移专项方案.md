# 本地库 Schema 迁移专项方案

> 日期：2026-12-06　｜　触发：作品卡重匹配 P3 端到端验证连续受阻
> 状态：**已实施**（2026-12-06 决策：D1=A 映射迁移 / D2=建迁移执行器 / D3=本地库实跑 + 结构校验；付费 LLM 实调不做）
> 实施结果见 §8；改动清单见 [本地库Schema迁移改动记录.md](本地库Schema迁移改动记录.md)。
> 早期只补了 `user.githubId/githubLogin` 两列（正确 schema，保留）；本次完成全量对齐。

---

## 1. 一句话结论

本地库 `admin_project`（127.0.0.1:3306）相对当前模型落后 **18 处 schema**，根因不是某次迁移失败，而是项目**根本没有迁移执行器（runner）也没有迁移记录表**——22 个迁移文件全靠人手动执行，漏跑无从追踪，本地库于是逐版本落后。要一次性补齐并防止再发生，需要三件事：**补缺口 + 处置 48 行旧权限数据 + 建立最小 runner**。

---

## 2. 为什么端到端验证会卡在这里（背景）

连续多轮尝试用本地库起服务验证 P3 批量重匹配，每次都被 `sequelize.sync()` 中断：

| 轮次 | 报错 | 处置 |
|------|------|------|
| 1 | `Key column 'githubId' doesn't exist in table`（user） | 补 `githubId`/`githubLogin` 两列 |
| 2 | `Key column 'code' doesn't exist in table`（permissions） | 停止逐个补列，改为全量排查 |

关键机制：`database-check.ts:32` 明确不用 `sync({alter:true})`（会与手写迁移冲突），`sync()` 只建新表不改列。但 Sequelize 的 `sync()` 仍会为**已存在的表**尝试建索引——索引字段在表里不存在就报错、bootstrap 中断。于是本地库的每处落后都要等启动时逐个暴露。

> 安全提示（已验证）：`adminBackend:dev` 脚本硬编码 `NODE_ENV=development -e .env.development`，指向**生产库** `122.51.117.18:23303`（端口 3279）。起本地库实例必须用 `npx cross-env NODE_ENV=production dotenv -e .env -- tsx ./src/main.ts`，日志确认「加载默认环境变量文件: .env」后再发请求。

---

## 3. 全量缺口清单（18 处）

用只读脚本加载 `seq.models` + `describeTable` 逐表比对 `rawAttributes` 得出（脚本用完已删）：

### 3.1 已存在表缺列（4 张表）

| 表 | 缺列 | 模型定义 | 对应迁移文件 | 数据量 | 补列方式 |
|----|------|---------|-------------|--------|---------|
| `permissions` | `code` STRING(100) NOT NULL UNIQUE, `module` STRING(50) NOT NULL, `source` TINYINT, `sortOrder` INT, `remark` STRING(255) | `schema/permission/index.ts` | **无**（11-18 权限重建未写迁移） | 48 行 | ⚠️ 见 §4，需决策 |
| `share` | `metaMatchStatus` STRING(16) NOT NULL DEFAULT 'unmatched' | `schema/share/Share.ts:259` | 无（10-10 落列时无迁移） | 28559 行 | `ADD COLUMN ... NOT NULL DEFAULT 'unmatched'`，大表 DDL 会锁表，选低峰 |
| `share_film` | `originCountries` JSON NULL | `schema/share/ShareFilm.ts:118` | `2026-10-15-001-share-film-item-origin-countries.ts` | 5869 行 | 直接跑现有迁移 |
| `resume` | `viewCount` INT NOT NULL DEFAULT 0, `lang` STRING(8) NOT NULL DEFAULT 'zh' | `schema/resume/index.ts:49-60` | `2026-11-12-002` / `2026-11-12-003` | 1 行 | 直接跑现有迁移 |

### 3.2 整表缺失（14 张）

`sequelize.sync()` 的职责就是建新表，这 14 张**无需手工干预**，服务启动时会自建：

- blog：`blog_article`（其余 blog 表已在）
- workflow：`workflow_definition`、`workflow_run`、`workflow_run_step`、`workflow_email_template`
- market：`market_quote_daily`、`market_news`、`market_outlook`、`market_event_impact`、`market_gold_quote`、`market_gold_alert`、`market_gold_quote_intraday`
- quiz：`ai_quiz`、`quiz_question_bank`

---

## 4. 核心难点：48 行旧权限数据怎么处置

这是本次唯一需要**用户拍板**的业务决策。旧表结构与新模型完全不同：

| 旧列（现状） | 新列（模型） | 映射可行性 |
|-------------|-------------|-----------|
| `name` = `user:create` | `code` = `user:create` | ✅ 直接对应 |
| `displayName` = `创建用户` | `name` = `创建用户` | ✅ 直接对应 |
| `resource` = `user` | `module` = `user` | ✅ 直接对应 |
| `type` = `menu`/`button` | `type` = 1(page)/3(action) | ⚠️ menu→1、button→3 语义近似 |
| `action` = `view`/`create` | 并入 `code` | ✅ `name` 已含动作 |
| `parentId`, `sort`, `status` | 无对应（新体系用 `sortOrder`/`status`） | `sort`→`sortOrder` 可映射 |

⚠️ 陷阱：若图省事给 `code` 加 `NOT NULL DEFAULT ''`，48 行全是空串，唯一索引 `permissions_code_unique` 立刻冲突。

### 三个选项

| 选项 | 做法 | 优点 | 代价 |
|------|------|------|------|
| **A. 映射迁移（推荐）** | 按上表 SQL 转换 48 行，保留 id 与授权关系 | 保留 `role_permissions` 对旧权限的授权 | 需确认 menu→page 的语义是否接受 |
| B. 清空重建 | 清空 permissions + role_permissions，启动时 `PermissionCollector` 自动 upsert 重建 | 最干净，与新体系完全一致 | 现有角色授权全部丢失，需重新配权 |
| C. 保留旧表另建 | 旧表改名 `permissions_legacy` 归档，新建空表 | 零数据风险、可回溯 | 库里多一张废弃表，授权同样需重配 |

**推荐 A**：本地库是测试环境，`role_permissions` 里的授权有调试价值；且映射关系清晰，风险可控。

---

## 5. 实施路径（决策后执行）

### P1 补列与迁移（一次性）
1. 备份 `permissions`/`share`/`share_film`/`resume` 表结构到 `.log/`（已对 user 表做过，格式见 `.log/user-table-before-github-columns.sql`）
2. 按 §4 决策处置 `permissions` 48 行；补 `code/module/source/sortOrder/remark`
3. 补 `share.metaMatchStatus`（大表 DDL 选低峰）、`share_film.originCountries`、`resume` 两列——后两表可直接跑 §3.1 列出的现有迁移文件
4. 起服务验证 `sequelize.sync()` 通过，14 张缺失表自动建成

### P2 建立最小 runner（防复发）
现状根因是"无执行器 + 无记录表 + 硬编码盘符"。最小改造：
- 新增 `sequence_meta` 表记录已执行迁移文件名
- 写一个 `run-migrations.ts` 遍历 `src/migrations/*.ts` 按文件名排序，未执行过的执行并登记
- 修复现有 22 个迁移文件里的硬编码 `Z:\frontAndBehind\...`（如 `2026-11-19-001:70`），改为 `process.cwd()` 解析
- 接入 `bootstrap()` 或单独脚本键 `adminBackend:migrate`

### P3 验证收口
本地库起服务后，用一条测试资源走通 P3 的识别→写回→消息回执链路（会调 LLM、写本地库，需单独确认）。

---

## 6. 需用户决策的点

| 编号 | 决策 | 选项 | 我的推荐 |
|------|------|------|---------|
| **D1** | 48 行旧权限数据 | A 映射 / B 清空重建 / C 归档 | **A 映射迁移** |
| **D2** | 是否建 runner | 建最小 runner / 仅补本次缺口 | **建最小 runner**（否则必然再落后） |
| **D3** | 是否立即做 P3 端到端 | 做（花钱调 LLM + 写本地库） / 以单测为准 | **以 14 单测为准即可** |

---

## 7. 附：验证依据与留痕

- 缺口清单来源：只读比对脚本（`seq.models.rawAttributes` vs `describeTable`），已删除，结论固化于本文 §3
- 已执行改动：仅 `user.githubId/githubLogin` 两列（幂等无损，备份在 `.log/user-table-before-github-columns.sql`）
- P3 代码验证：14/14 单测 + 后端 typecheck/lint 全绿，与远端 0/0，提交 `14f9ab42`
- 工作日志：`.workbuddy/memory/2026-12-05.md` 记录了完整排查过程

---

## 8. 实施结果（2026-12-06）

### 8.1 决策落定

| 编号 | 决策 | 实际选择 | 理由 |
|------|------|---------|------|
| D1 | 48 行旧权限数据 | **A 映射迁移** | id 与 `role_permissions` 72 行授权关系完整保留；48 行 `name` 无重复，唯一索引零冲突 |
| D2 | 是否建 runner | **建最小执行器** | 根因是"无执行记录 + 无入口"，只补缺口必然复发 |
| D3 | 是否立即做付费 E2E | **本地库真跑 + 结构校验，不调 LLM** | 业务逻辑正确性由 14 条单测证明；启动链路由 `initDatabase()` 真跑证明 |

### 8.2 补充发现的缺口（类型级，方案编写时未覆盖）

用 `rawAttributes` 与 `information_schema.COLUMNS` 逐列比对（只读脚本，产物 `.log/db-model-compare-before.json`）发现：

| 表 | 类型/长度缺口 | 处置 |
|----|--------------|------|
| `permissions` | `type` 仍是 `VARCHAR(20)`，模型要求 `TINYINT` | 数据映射后 `changeColumn` |
| `resume` | `img` 仍是 `VARCHAR(255)`，模型要求 `TEXT` | `changeColumn` |
| `share` | `url` 仍是 `VARCHAR(1000)`，模型要求 `VARCHAR(2000)` | `changeColumn` |
| `share` | `hasTree` STORED 生成列缺失 | post 阶段迁移 `2026-10-08-001` |
| `share` | `ft_share_title_original` FULLTEXT 索引缺失 | post 阶段迁移 `2026-12-03-001` |

> `uuid → CHAR(36)`、`double precision → DOUBLE`、`text → MEDIUMTEXT` 是 MySQL 方言映射差异，非真实缺口。

### 8.3 执行器设计（防复发）

- 显式清单 `src/migrations/manifest.ts`：磁盘文件与清单必须一一对应，新增迁移不登记会被单测拦截。
- 执行记录表 `schema_migrations`：记录 name / checksum / kind / phase / appliedAt / durationMs。
- **legacy 基线**：历史迁移只在首次运行时登记，不重放——`2026-07-17-001` 直接 `createTable`，重放会炸存量库。
- **受管迁移**：执行后登记 checksum；已执行文件内容变化即 fail-fast，需新增迁移或显式 `--refresh-checksum`。
- 两阶段时序：`pre 迁移（补列）→ sequelize.sync() → post 迁移（生成列/FULLTEXT）`。
- `schema_migrations` 已加入 `dropUnregisteredTables()` 保护名单，避免下次启动被当孤儿表删除。
- 命令：`pnpm adminBackend:migrate`（默认本地 `.env`）、`:status`、`-- --dry-run`、`-- --down <name>`；生产需 `--allow-prod`。

### 8.4 验证结论

- 迁移记录 **23 条**（20 legacy 基线 + 3 managed 执行）；重跑 23 条全部跳过，幂等成立。
- `initDatabase()` 真跑通过，迁移记录 23 → 23 未被孤儿清理删除；`permissions` 48 行、空 code 0 行；`role_permissions` 72 行不变。
- 新权限码插入探针（事务内插入后回滚）通过：旧 `displayName`/`action` NOT NULL 无默认值已不再阻断权限收集器 upsert。
- 模型比对 `missing columns: []`；剩余 17 项均为方言误报。
- 迁移单测 **13/13**、后端 typecheck 全绿；本次改动文件 ESLint 零错误（全库 lint 的 2 个错误来自其他会话未提交文件，未混入本次改动）。
- 全量单测 695/705 通过：10 个失败均为既有问题——6 个因 `test:unit` 加载 `.env.development`（指向生产库 122.51.117.18:23303）触发 no-network 守卫，4 个为 cron/seo/页面码断言失败；对应源码本次零改动。
- 日志留痕：`.log/db-migration-run.log`、`.log/db-migration-run2.log`、`.log/db-migration-rerun.log`、`.log/db-bootstrap-verify.log`、`.log/db-schema-audit-before|after.json`、`.log/permissions-before-alignment.json`。
