# admin 项目数据库迁移 Supabase 可行性报告

> 日期：2026-12-03
> 范围：`backend/apps/crossPlatformBackend`（admin 项目后端，Koa + Sequelize + MySQL）
> 性质：可行性验证（静态代码盘点 + Supabase 真实实例只读探针 + Sequelize PG 方言 DDL 生成测试）
> 约束：全程未在任何数据库执行 DDL/DML，未在用户 Supabase 项目留下任何对象。

---

## 一、结论（TL;DR）

**技术上可行，但不是"改个连接串"的小工程，属于中型迁移项目。**

| 维度 | 结论 |
|---|---|
| 数据库引擎迁移 | 可行，Sequelize v6 原生支持 postgres dialect，51 张表无外键/关联装饰器，数据迁移本身可控 |
| 代码改造量 | **大**：至少 12 个 repository + 10 余个 service + 21 个手写迁移脚本含 MySQL 专有语法，需逐条翻译 |
| Supabase 托管 | 可行，但只能替代数据库层；当前常驻 Koa 进程、Cron、自建 WebSocket、本地磁盘文件存储都不在 Supabase 替代范围内 |
| 认证/存储/实时 | 建议**不迁移**或分期：自签 JWT + 自管 RBAC、本地文件、进程内事件总线与 Supabase Auth/Storage/Realtime 语义不一致，强切会放大风险 |
| 推荐路径 | 分三阶段：①PG 方言兼容改造（本地/测试库） → ②Supabase 项目 + 数据迁移 + 双写校验 → ③（可选）BaaS 能力分期接入 |
| 最大风险 | MySQL 专有 SQL 翻译的正确性、时区口径（当前 `+08:00` 墙钟 vs Supabase UTC）、大小写敏感排序规则差异、连接池/会话语义 |

**建议决策**：如果目标是"降低数据库运维成本 + 获得托管备份/PITR"，值得做；如果目标是"上 Serverless / 免运维全部能力"，当前架构耦合度不支持一步到位，需要先做应用分层解耦。

---

## 二、现状盘点（迁移影响面）

### 2.1 数据库规模与结构

| 项目 | 数据 |
|---|---|
| Sequelize 模型 | 51 个业务模型（`src/schema/`，52 个文件含 baseModel） |
| 表数量 | 51 张（另有 `shareCategory` 为孤立表，无注册模型） |
| 字段声明 | 约 509 处 `DataType.*` |
| 关联关系 | **0 处**（无 hasMany/belongsTo/belongsToMany 装饰器），JOIN 全部手写 SQL |
| 外键约束 | **0 处**，一致性完全靠应用层事务 |
| 事务使用点 | 约 9 处（标准 Sequelize API，PG 可保留） |
| 手写迁移脚本 | 21 个（`src/migrations/`，无 umzug 运行器，人工执行） |
| 启动建表 | `sequelize.sync()`（`utils/database-check.ts:34`），仅创建缺失表 |

**评价**：无外键、无关联装饰器这一点显著降低了迁移难度——不存在外键依赖顺序、级联策略重建问题。但代价是所有 JOIN 都是裸 SQL，必须逐条翻译。

### 2.2 关键配置

- 方言：`src/config/db.ts:83` `dialect: 'mysql'`
- 时区：`db.ts:87-95` `timezone: '+08:00'`，明确"库内 DATETIME 一律北京墙钟，禁止 CONVERT_TZ"
- 连接池：`pool.max = 5`
- 库名：`birthdayDb`（生产）/ `birthdayDb_test`（local）
- 环境变量：`DATABASE_HOST/PORT/NAME/PASSWORD`、`USER_NAME`

### 2.3 MySQL 专有语法清单（改造工作量核心）

| 类别 | 出现位置（代表性） | 数量级 | PG 对应写法 |
|---|---|---|---|
| `DATE_FORMAT` | ActiveUserRepository、CronLogRepository、MarketRepository、MailReportService、ShareRepository | 7+ 处 | `TO_CHAR` |
| `JSON_EXTRACT`/`JSON_UNQUOTE`/`->>'$.x'` | ShareRepository、ShareService、CronLogRepository、MailReportService 等 | 20+ 处 | `jsonb #>> '{a,b}'` / `->>` |
| `GROUP_CONCAT(... SEPARATOR)` | ContentDedupService:46 | 1 处 | `STRING_AGG(... ORDER BY ...)` |
| 生成列（STORED + JSON_EXTRACT） | `2026-10-08-001-share-has-tree.ts:23-34` | 1 处 | PG generated column（表达式须 immutable） |
| `/*+ INDEX() */` 优化器提示 | ShareRepository:98-122 | 2+ 处 | PG 无对应语法，需调整索引/查询 |
| `ON DUPLICATE KEY UPDATE`（经 `updateOnDuplicate`） | MarketRepository:61、GoldService | 4+ 处 | `ON CONFLICT (...) DO UPDATE` |
| `INSERT IGNORE`（经 `ignoreDuplicates`） | ShareExcelImportService:369、BlogExtendService:53 | 2 处 | `ON CONFLICT DO NOTHING` |
| `RAND()` | AiQuiz:193、ShareService:159 | 2 处 | `RANDOM()` |
| `DATE_SUB(NOW(), INTERVAL)` | ShareRepository:605 | 1 处 | `NOW() - INTERVAL '30 days'` |
| `CAST AS UNSIGNED` | MailReportService:121,126 | 2 处 | `::bigint` |
| `SET SESSION information_schema_stats_expiry` / `OPTIMIZE TABLE` | AppLogRepository:22,60-63 | 各 1 处 | PG 无对应，改 `ANALYZE`/`VACUUM` |
| 反引号标识符 | 遍布 repository | 大量 | 双引号或去掉 |
| 隐式大小写不敏感（`utf8mb4_unicode_ci`） | ShareRepository:578、jwtMiddleware:89 | 潜在多处 | PG 默认大小写敏感，需显式处理 |

### 2.4 认证 / 存储 / 实时

| 能力 | 现状 | 与 Supabase 对应关系 |
|---|---|---|
| 鉴权 | 自签 JWT（`packages/utils/src/jwt.ts`）+ 自管 `user/roles/permissions` RBAC + TTL 缓存，WS 也走 token | 保留自签 JWT 则**零改造**；切 Supabase Auth/RLS 需重写中间件、角色模型、WS 授权 |
| 文件存储 | 本地磁盘 `src/upload` + `/upload` 静态路由，无对象存储、无 signed URL | Supabase Storage 可承接，但需重写上传/URL + 搬迁存量文件 |
| 实时 | 自建 `ws` 网关 `/ws/realtime` + 进程内事件总线，11 类业务语义事件，前端 WS + 轮询双轨 | Realtime `postgres_changes` 语义不同（表变更 vs 业务事件），且有重放/权限差异，不建议直接替换 |
| 部署 | 常驻 Node + Cloudflare Tunnel + Vercel/Workers + Docker | Supabase 不替代计算层，Tunnel/容器/Cron 仍需维护 |

---

## 三、实测验证（Supabase 真实实例）

登录用户 Supabase 账号（GitHub 授权），使用已有项目 `ylfiytwdyjdbusgqxgup`（ap-southeast-1，Free/NANO）。所有 SQL 均为**只读 SELECT**，结果如下：

### 3.1 引擎与函数兼容性

| 探针 | 结果 | 判定 |
|---|---|---|
| PostgreSQL 版本 | `17.11` | ✅ 现代版本 |
| `to_char(now(),'YYYY-MM-DD')` | `2026-12-03` | ✅ 替代 `DATE_FORMAT` |
| `jsonb #>> '{tree,a}'` / `->>` | `1` / `101` | ✅ 替代 `JSON_EXTRACT`/`JSON_UNQUOTE` |
| `string_agg(x,',' ORDER BY x DESC)` | `c,b,a` | ✅ 替代 `GROUP_CONCAT` |
| `'ABC' = 'abc'` | `false` | ⚠️ **PG 大小写敏感**，与 MySQL ci 排序规则行为不同 |
| `'abc' ~* '^ABC$'` | `true` | ✅ 有正则忽略大小写能力可兜底 |
| `to_char(now() - interval '30 days', ...)` | `2026-11-03` | ✅ 替代 `DATE_SUB` |
| `random()` / `greatest()` | 正常 | ✅ |

### 3.2 类型系统（关键风险）

| 探针 | 结果 | 判定 |
|---|---|---|
| PG 中 `tinyint` 类型是否存在 | **不存在（0）** | ❌ **硬阻塞** |
| PG 中 `json`/`text`/`int8` | 存在 | ✅ |
| Sequelize PG 方言生成 `TINYINT` 列 | 原样输出 `TINYINT` | ❌ **建表会失败**，必须改模型定义 |
| Sequelize PG 方言生成 `TEXT('medium')` | 降级为 `TEXT` | ✅ 自动兼容 |
| Sequelize PG 方言生成 `INTEGER.UNSIGNED` | 降级为 `INTEGER`（带 warning） | ✅ 自动兼容 |
| Sequelize PG 方言生成 `ENUM` | `"public"."enum_xxx"` 独立枚举类型 | ⚠️ 需处理 schema/类型名 |
| Sequelize PG 方言生成 `DATE` | `TIMESTAMP WITH TIME ZONE` | ⚠️ 与当前墙钟口径冲突 |
| `ignoreDuplicates` → `ON CONFLICT DO NOTHING` | 正常生成 | ✅ |
| `updateOnDuplicate`（带唯一键） | 底层生成器需真实 Model 索引元数据，方言层面支持 | ⚠️ 需在真实表上实测 |

### 3.3 时区（高风险）

| 探针 | 结果 |
|---|---|
| Supabase 会话 `TimeZone` | `UTC` |
| `now()` | `2026-12-03 11:26:31+00` |
| `now() AT TIME ZONE 'Asia/Shanghai'` | `2026-12-03 19:26:31` |
| `'2026-12-03 19:30:00'::timestamp AT TIME ZONE 'Asia/Shanghai'` | `2026-12-03 11:30:00+00` |

**结论**：当前项目把 DATETIME 当"北京墙钟"存（不含时区信息），PG 的 `timestamptz` 会按 UTC 解释并转换。迁移时必须二选一：
- 方案 A：全部改 `timestamp without time zone`（`TIMESTAMP`），保持墙钟语义，Sequelize 层继续用 `timezone: '+08:00'` —— **改动最小，推荐**
- 方案 B：改 `timestamptz` 并统一 UTC 存储，需重写所有手写 SQL 的时间处理，回归面极大

### 3.4 连接与网络

- 项目连接串直接连接走 IPv6，Session pooler 支持 IPv4（免费），地址 `aws-1-ap-southeast-1.pooler.supabase.com:5432`
- 连接串需数据库密码，页面仅显示 `[YOUR-DATABASE-PASSWORD]` 占位；**未重置密码**（避免影响用户现有项目）
- 后续实际迁移时需用户在 Supabase 控制台设置/提供数据库密码

---

## 四、推荐迁移路径

### 阶段一：PG 方言兼容改造（不碰 Supabase）

1. 依赖：`backend` 增加 `pg`、`pg-hstore`，移除 `mysql2`
2. 模型：修复所有 `TINYINT` → `SMALLINT`/`INTEGER`（约 20 处）；`ENUM` 评估改 `STRING` + CHECK；`DATE` 明确 `TIMESTAMP`（无时区）
3. 手写 SQL：按 §2.3 清单逐条翻译，每条配回归测试
4. 幂等写入：`updateOnDuplicate` 改 `ON CONFLICT ... DO UPDATE`，显式指定冲突目标
5. 大小写敏感：确认所有依赖 ci 语义的查询，显式改 `LOWER()` 或 `citext`
6. 时区：统一按方案 A（`timestamp` + `timezone: '+08:00'`）
7. 迁移脚本：21 个手写迁移翻译为 PG 版（建议用 Supabase CLI migrations 管理）
8. 验收：本地 PG 或测试库跑通全量 typecheck + 核心 API 回归

### 阶段二：Supabase 项目 + 数据迁移

1. 用户提供/设置 Supabase 数据库密码，拿到连接串（建议 Session pooler，IPv4 兼容）
2. 用 `pg_dump`/`mysql2` 导出 → 数据转换（类型/JSON/时区）→ `psql` 导入
3. 数据量与停机窗口评估：当前 `share` 表含大量 JSON 文件树，需分批迁移
4. 双跑校验：新旧库只读对比关键表 count/抽样 checksum
5. 灰度切换：`DATABASE_*` 环境变量切 Supabase，保留回滚开关

### 阶段三（可选）：BaaS 能力分期接入

| 能力 | 优先级 | 说明 |
|---|---|---|
| Storage | 中 | 解决本地磁盘单机依赖，需搬文件 + 改 URL |
| Auth/RLS | 低 | 自签 JWT + RBAC 已稳定，除非有明确需求否则不动 |
| Realtime | 低 | 现有 WS + 轮询双轨可用，`postgres_changes` 语义不匹配 |
| Edge Functions | 低 | 当前常驻进程 + Cron 强依赖有状态环境，不适合函数化 |

---

## 五、工作量与风险

### 5.1 粗估工作量

| 工作项 | 估算 |
|---|---|
| 模型与类型修复 | 1~2 人日 |
| 原生 SQL 翻译 + 回归测试 | 5~8 人日（最大项） |
| 迁移脚本重写 | 2~3 人日 |
| 时区/排序规则语义修正 | 1~2 人日 |
| 数据迁移 + 双跑校验 | 2~3 人日 |
| BaaS 能力（可选） | 各 2~5 人日 |
| **合计（阶段一+二）** | **约 11~18 人日** |

### 5.2 Top 5 风险

1. **MySQL 专有 SQL 翻译错误**：20+ 处 JSON 路径 + 7+ 处 `DATE_FORMAT` + 手写 JOIN，任何一处错误都可能造成静默数据错误；必须逐条配回归测试
2. **时区口径**：当前"北京墙钟"是刻意设计（`db.ts` 大段注释），PG `timestamptz` 语义不同，选错方案会导致全局 8 小时偏差
3. **大小写敏感**：MySQL `utf8mb4_unicode_ci` 隐式 ci，PG 默认 cs，权限名/资源名匹配可能退化
4. **幂等写入语义**：`REPEATABLE READ` → `READ COMMITTED`，`updateOnDuplicate` → `ON CONFLICT`，竞态窗口变化需重验
5. **Supabase 免费层限制**：NANO 套餐 60 连接、磁盘 2GB（当前 14%）；数据量增长或高并发时需评估升级

---

## 六、待用户确认

1. 迁移目标优先级：只要托管数据库（阶段一+二），还是要包含 BaaS 能力（阶段三）？
2. 是否接受阶段一先在**本地/测试 PG** 完成全量改造与回归，再切换 Supabase？
3. Supabase 数据库密码：请在控制台设置后提供，或由你自行配置（我不主动重置）
4. 停机窗口：数据迁移期间是否允许只读/短暂停服？
5. 现有 Supabase 项目 `ylfiytwdyjdbusgqxgup` 是复用还是新建专用项目？

---

## 附录：本次验证痕迹

- 静态盘点：读取 537 个源码文件，Grep 全量 MySQL 专有语法
- Supabase 实测：8 组只读 SELECT 探针，全部通过浏览器 SQL Editor 执行
- 方言验证：Sequelize v6.37.8 + `pg` 驱动（临时目录），`queryGenerator` 生成 PG DDL，验证 10 种字段类型
- 未做：任何 DDL/DML、数据库密码重置、用户项目配置变更
- 探针标签页已关闭；本地临时探针脚本已清理
