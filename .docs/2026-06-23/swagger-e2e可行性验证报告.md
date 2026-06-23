# Admin 后端 E2E 自动化测试可行性验证报告

**验证时间**：2026-06-23
**验证人**：Agent A
**验证目标**：`pnpm adminBackend:test:e2e` 是否真能一键跑通

---

## 一、环境检查

### .env 数据库配置（实际值）
- `DATABASE_HOST`：127.0.0.1
- `DATABASE_PORT`：3306
- `USER_NAME`：root
- **`DATABASE_PASSWORD`：`a3a40cf451d56314`**（注意：任务说明里写的是 `123456`，但实际 `.env` 里是 `a3a40cf451d56314`）
- `DATABASE_NAME`：birthdaydb_test
- `PORT`：30033

### MySQL 连接性
- MySQL 8.4.7 服务在线，3306 端口可达
- **用 `root/123456` 登录成功**（探针验证：可列出所有库，包含 `birthdaydb_test`）
- **用 `root/a3a40cf451d56314` 登录失败**：`Access denied for user 'root'@'localhost'`
- 结论：**当前 `.env` 里写的密码与 MySQL 实际授权不符**

### 端口占用情况（30033 / 3279）
- 30033：未占用
- 3279：未占用
- E2E 默认 `PORT=30033`（从 `.env`），脚本里兜底默认 3279

---

## 二、swagger-e2e.ts 实现摘要

| 项目 | 实现 |
|------|------|
| 启停服务方式 | `child_process.spawn(node, [ts-node, ./src/main.ts])`，父进程等 Swagger 就绪后自杀子进程 |
| Swagger URL 候选 | `/swagger-json`、`/swagger.json`、`/api/swagger-json`、`/api/swagger.json` |
| 测试用户 | `TEST_USER_NAME`（默认 `e2e_test`）/ `TEST_USER_PASSWORD`（默认 `e2e_test_123456`） |
| 前置流程 | 调 `user/create`（容错）→ `user/login` 取 token → 尝试给该用户挂 admin 角色 |
| 启服务超时 | 120000ms（2 分钟） |
| 单请求超时 | 30000ms |
| 跳过规则 | `/swagger*` 自身、含 `{` `}` 路径参数、`/user/login`、`/user/create` 跳过；非 GET 默认在 `read` 模式跳过（`full` 模式才跑写接口） |
| 通过判定 | HTTP 2xx 且响应体含 `code/success/msg` 字段 |
| 报告产出 | `test-reports/api-e2e/<时间戳>/report.{json,html,junit.xml}` |
| 模式开关 | `E2E_MODE=full` 跑写接口；`E2E_START_SERVER=0` 跳过自启 |

---

## 三、跑 E2E 结果

### 第一次跑（直接 `pnpm adminBackend:test:e2e`）
- **退出码**：1
- **结果**：直接失败，应用启动阶段就崩
- **失败原因**：
  ```
  ❌ 数据库连接失败: message=Access denied for user 'root'@'localhost' (using password: YES)
  ```
- 根因：`.env` 里 `DATABASE_PASSWORD=a3a40cf451d56314`，但 MySQL 实际授权是 `root@127.0.0.1` 用密码 `123456`（`root@localhost` 也认 `123456`）。

### 第二次跑（命令行覆盖 `DATABASE_PASSWORD=123456`，不修改 `.env`）
- **退出码**：1
- **结果**：数据库连接通过、表同步成功，但初始化种子数据时崩
- **失败原因**：
  ```
  ❌ 基础数据初始化失败: message=Cannot read properties of undefined (reading 'transaction')
  TypeError: Cannot read properties of undefined (reading 'transaction')
    at .../scripts/seed-permission-data.ts:158:39
  ```
- 根因：`scripts/seed-permission-data.ts` 顶部写的是
  ```ts
  import { sequelize } from '../src/config/db'
  ```
  而 `src/config/db.ts` 实际只 `export default seq`，**没有命名导出 `sequelize`**。结果这个 import 拿到 `undefined`，第 158 行 `sequelize.transaction()` 就抛 TypeError。
- 同样问题：`scripts/seed-user-roles.ts` 是否也走命名导入需要核对（参考 `head -20 scripts/seed-user-roles.ts`，但本次没复现因为它在 `seedPermissionData` 之前调用并成功了）。这条警告作为后续可能踩到的雷点列出。

### 跑了多少接口
- **跑了 0 个接口**——应用根本起不来，`test-reports/api-e2e/` 目录也没生成
- 通过 0 / 跳过 0 / 失败 0

---

## 四、覆盖率评估

**本次无法评估**——E2E 在前置启动阶段就崩了，连 Swagger spec 都没拉到，谈不到 Controller 覆盖。

理论覆盖范围（看 swagger-e2e.ts 的设计）：
- 启动 → 拿 `/swagger-json` → 遍历 `paths.{get,post,put,delete}` → 调 `axios`
- 跳过：`/swagger*` + 含路径参数 + `/user/login|create`
- `read` 模式（默认）：只跑 GET；`full` 模式：跑所有 GET/POST/PUT/DELETE
- P0 Controller 理论可达：`User / Role / Resume / AuthWeapp / Menu / Permission / SystemPage / Navigation / Shop / Decorate / ...`（任何 `@Router` 装饰过的都会出现在 swagger spec 里）

---

## 五、结论

| 维度 | 结论 |
|------|------|
| E2E 自动化测试是否可用 | **不可用**——命令能跑，但跑不出任何结果 |
| 阻塞问题数 | 2 个 |
| 阻塞问题等级 | 都是 P0（启动阶段就挂） |

### 阻塞问题

1. **`.env` 中 `DATABASE_PASSWORD` 配错**
   - 实际：`a3a40cf451d56314`
   - MySQL 实际授权：`123456`（`root@127.0.0.1` 和 `root@localhost` 都是这个）
   - 影响：应用连不上 MySQL，启动即失败

2. **`scripts/seed-permission-data.ts` 命名导入错误**
   - 文件 `import { sequelize } from '../src/config/db'`，但 `src/config/db.ts` 只 `export default seq`
   - 导致 `sequelize.transaction()` 报 `Cannot read properties of undefined`
   - 影响：`database-check.ts` 在 `initDatabase()` 阶段调用 `seedPermissionData()` 时崩溃，应用退出码 1

### 修复建议

1. **改 `.env`**（这是文档规定的开发配置，不算"测试代码"）：
   ```diff
   - DATABASE_PASSWORD=a3a40cf451d56314
   + DATABASE_PASSWORD=123456
   ```
   建议同步检查 `.env.development` / `.env.production`，确认三套环境密码一致。

2. **改 `scripts/seed-permission-data.ts` 顶部导入**（改成默认导入）：
   ```diff
   - import { sequelize } from '../src/config/db'
   + import sequelize from '../src/config/db'
   ```
   并同时核对 `scripts/seed-user-roles.ts` 是否有同样问题。

3. **可选加固**（属于 swagger-e2e.ts 改造范围，用户约束说"不要改 swagger-e2e.ts"，所以列出但不实施）：
   - 在 `waitForServerReady` 失败时，把 `getTail()` 错误日志输出更醒目，便于定位启动失败原因
   - 数据库连接失败时给出明确提示："请检查 .env 中 DATABASE_PASSWORD"

### 修复后再跑

修完上面 1 和 2 后，预计：
- 应用能正常启动（数据库 OK + 种子数据初始化 OK）
- swagger-e2e.ts 能拉到 `/swagger-json`
- 在 `read` 模式（默认）下能跑完所有 GET 接口（不含路径参数、不含 `/user/login`）
- 在 `full` 模式下还能跑 POST/PUT/DELETE（会写入测试数据）
- 报告落在 `test-reports/api-e2e/<时间戳>/`，含 `report.json/html/junit.xml`

### 附：未经验证的设计假设

- Swagger 服务在 `koa-swagger-decorator` 装饰路由都注册的前提下能输出完整 spec——本次没验证
- `user/create` 和 `user/login` 接口是否真的存在并接受 `{ userName, password }` 字段——本次没验证
- `Role.findOrCreate({ where: { name: 'admin' } })` 在 seed-permission-data 启动前能否找到 admin 角色——本次没验证
- `.env` 里 `ADMIN_USER_NAME=admin` 和测试用 `e2e_test` 用户的角色关系——本次没验证

---

**报告生成时间**：2026-06-23
**生成工具**：Agent A
**Agent A 完成**
