# Admin 后端自动化测试

> 日期：2026-06-23
> 作者：AI
> 状态：部分已实施

## 1. 背景

Admin 后端（`crossPlatformBackend`）实际有 **17 个活跃 Controller**（另 3 个空壳），共 **74 个 API 端点**（GET 29 / POST 23 / PUT 13 / DELETE 9），涵盖用户、权限、角色、简历、商店、装修等核心业务域。但测试现状堪忧：

- `package.json` 定义了 `adminBackend:test` 命令调用 `jest`，但 **Jest 未安装、无 jest.config**，该命令实际报错
- fileManagerServer 的测试框架是 **`node:test`**（Node.js 内置），不是 Vitest/Jest——`backend/vitest.config.ts` 存在但 vitest 未安装
- 仅有两个 Swagger 脚本：`swagger-smoke-test.ts`（仅 GET 冒烟，需手动启服务）和 `swagger-e2e.ts`（自动启停服务，覆盖全接口）
- **没有任何单元测试**，15 个 Service 类、8 个 middleware 完全裸奔
- 审查还发现：`PermissionController` 4 个端点的鉴权中间件被注释掉，`schema/baseModal/` 是 `baseModel` 的拼写重复

核心痛点：每次改完后端代码，只能手动启动服务、手动点接口验证，效率低且容易遗漏回归问题。

## 2. 目标

- **目标 1**：搭建 `tsx + node:test` 单元测试框架，Service 层核心逻辑测试覆盖 ≥ 60%
- **目标 2**：E2E 测试可一键运行（复用 `swagger-e2e.ts`），覆盖 P0 Controller 的 happy path
- **目标 3**：CI 可集成——push 或 MR 时自动跑测试，失败阻断合并

## 3. 范围

### 包含

- 安装测试依赖（`tsx` 用于运行 `.ts` 测试文件）
- 修复 `adminBackend:test` 命令（从 `jest` 改为 `tsx --test`）
- 单元测试：middleware（JWT、CORS、限流、错误处理）
- 单元测试：Service 层核心业务逻辑（需解决 CJS 模式下 `mock.module()` 兼容性）
- E2E 测试：基于现有 `swagger-e2e.ts`，可选集成到 `node:test` 框架
- 测试文件统一放 `.test/` 目录（与 fileManagerServer 一致）
- 一键测试命令

### 不包含

- 前端 E2E 测试（Playwright / Cypress）
- 性能 / 压测
- Mock 外部服务（微信 API、天气 API、翻译 API）的完整模拟
- 修复已发现的安全问题（PermissionController 鉴权注释等）——另行处理

### 后续（未来版本扩展）

- 覆盖全部 Controller（当前先覆盖核心域）
- 集成测试：多步骤业务流程（注册→登录→创建简历→导出）
- API Contract Testing（前后端接口契约校验）
- 测试覆盖率报告（c8）
- Service 层单元测试（需将 tsconfig 改为 ESM 或引入 ts-node ESM loader 以支持 `mock.module()`）

## 4. 用户故事

```
作为 开发者
我想要 改完后端代码后一键运行测试
以便 快速确认没有引入回归 bug

作为 开发者
我想要 在 CI 中自动跑测试
以便 MR 合并前保证代码质量

作为 新加入的开发者
我想要 看到测试用例了解接口行为
以便 快速理解业务逻辑
```

## 5. UI/UX

本需求无前端界面，纯后端测试基础设施。

测试命令交互：

```bash
# 单元测试（不依赖数据库，秒级完成）
pnpm adminBackend:test

# E2E 测试（自动启停服务，依赖 MySQL）
cd backend && pnpm adminBackend:test:e2e
```

## 6. API 契约

测试本身不新增 API，但需要验证现有 API 的响应契约：

```typescript
// 所有接口统一响应结构
{
  code: number,      // 0=成功, 非0=失败
  success: boolean,
  msg: string,
  data: any
}

// 列表接口 data 结构
{
  records: T[],
  total: number,
  current: number,
  size: number
}
```

**注意**：路由双重注册——每个端点同时挂在 `/` 和 `/api` 前缀下（148 条路由记录对应 74 个逻辑端点）。E2E 测试统一走 `/api` 前缀。

### 活跃 Controller 列表（17 个，按端点数排序）

| Controller | 端点数 | GET/POST/PUT/DELETE | 优先级 | 测试重点 |
|-----------|--------|---------------------|--------|---------|
| UserController | 11 | 2/3/5/1 | P0 | 登录、注册、JWT 签发、密码变更、角色切换 |
| RoleController | 8 | 3/3/1/1 | P0 | 角色 CRUD、用户-角色分配、角色-权限分配 |
| DataPermissionController | 7 | 3/2/1/1 | P1 | 数据权限范围计算、自定义规则解析 |
| DecorateController | 6 | 3/1/1/1 | P2 | 装修配置序列化/反序列化 |
| NavigationController | 6 | 3/1/1/1 | P1 | 场景激活约束（同一场景仅一个激活） |
| PermissionController | 6 | 2/2/1/1 | P1 | 权限树构建（**4 个端点鉴权被注释，安全风险**） |
| ResumeController | 5 | 2/1/1/1 | P0 | 简历 CRUD、JSON data 字段解析 |
| SystemPageController | 5 | 2/1/1/1 | P2 | 系统页面 CRUD、受保护页面删除拦截 |
| ShopController | 4 | 1/1/1/1 | P2 | 门店编码自动生成、经纬度归一化 |
| UploadController | 4 | 0/4/0/0 | P1 | 文件上传、URL 构建（含 2 个 legacy 兼容路径） |
| UserProfileController | 3 | 3/0/0/0 | P1 | 用户画像查询（含 2 个 legacy 兼容路径） |
| AuthWeappController | 2 | 0/2/0/0 | P0 | 微信登录、手机号绑定（依赖外部微信 API） |
| FakeApiController | 2 | 1/1/0/0 | P3 | 测试数据生成 |
| ToolController | 2 | 1/1/0/0 | P2 | 翻译代理、非法请求日志 |
| IconsController | 1 | 1/0/0/0 | P3 | 静态图标列表 |
| WeatherForGaode | 1 | 1/0/0/0 | P3 | 天气 API 代理 |
| Static (inline) | 1 | 1/0/0/0 | P3 | 默认头像 base64 |

### 空壳 Controller（0 端点，不纳入测试）

- `MenuController` — 空文件
- `LogController` — 空文件
- `TestController` — 空文件

## 7. 数据模型

测试不修改现有数据模型。测试数据策略：

| 层级 | 数据库依赖 | 策略 |
|------|-----------|------|
| **单元测试** | 无 | mock Repository 层，不依赖真实 MySQL |
| **E2E 测试** | 需要 MySQL | 使用现有 `.env` 配置的 `birthdaydb_test` 数据库，`initDatabase()` 自动 seed |

14 个活跃 Sequelize 模型：User、Role、Permission、UserRole、RolePermission、DataPermission、Resume、Navigation、Shop、AuthWeapp、SystemPage、CustomPage、IllegalRequest、Authority

5 个空壳模型（0 行代码）：Menu、LoginLog、LoginDevice、OperateLog、RiskAlert

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| MySQL 未启动 | 单元测试正常运行（mock DB）；E2E 给出明确错误提示并 exit 1 |
| 端口被占用 | E2E 脚本自动检测（已有 `main.ts` 自愈逻辑：`fuser -k` + 重试） |
| 测试间数据污染 | E2E 使用 `birthdaydb_test` 独立库，`initDatabase()` 每次 sync + seed |
| JWT 过期 | E2E 自动登录获取新 token（已有 `ensureTestUserAndLogin` 逻辑） |
| 测试超时 | 单元测试 10s/case，E2E 整体 120s（已有超时逻辑） |
| Swagger spec 获取失败 | E2E 脚本尝试 4 个候选 URL，全部失败给出友好提示 |

## 9. 风险

| 类型 | 风险 | 应对方案 |
|------|------|---------|
| 技术 | `koa-swagger-decorator` 装饰器路由与测试框架的兼容性 | 单元测试 mock Repository 层，不启动真实路由；E2E 复用现有 `swagger-e2e.ts` |
| 技术 | Service 层 mock 成本——UserService 直接调用 `sequelize.transaction()` 和 Schema 模型 | 优先测试不依赖事务的方法（`comparePassword`、`buildMenuTree`、`buildDataPermissionQuery`）；事务相关方法用集成测试覆盖 |
| 技术 | `mock.module()` 在 CJS 模式下不支持 top-level await | Service 层测试需将 tsconfig 改为 ESM 或引入 ts-node ESM loader |
| 兼容性 | `swagger-e2e.ts` 是独立脚本，不在测试框架内 | 保留作为独立脚本；后续可抽取 server 启停逻辑到 `beforeAll`/`afterAll` |
| 性能 | 74 个端点全量 E2E 耗时长 | 分层：P0 核心域（User/Role/Resume/AuthWeapp）每次跑，P2/P3 可选 |
| 安全 | 测试数据库暴露敏感数据 | 测试库使用假数据（`e2e_test`），不复制生产数据 |

## 10. 验收标准

- [x] `pnpm adminBackend:test` 可正常运行（`tsx --test`），输出测试报告
- [x] middleware 单测覆盖：jwtMust（3 种场景）、CORS（6 种场景）、rateLimit（4 种场景）、errorHandler（6 种场景）
- [x] 测试文件统一在 `.test/` 目录下，不散落在源码目录
- [x] 测试失败时有清晰的错误输出（哪个 case、期望值、实际值）
- [ ] Service 层核心单测覆盖（受 `mock.module()` CJS 兼容性限制，需后续解决）
- [ ] `pnpm adminBackend:test:e2e` 可一键运行（复用现有 swagger-e2e.ts）
- [ ] E2E 覆盖 P0 Controller（User/Role/Resume/AuthWeapp）所有 GET + 关键 POST
- [ ] CI 可集成（`.gitlab-ci.yml` 或 GitHub Actions 中增加 test stage）

---

## 附录 A：现有测试基础设施盘点

### 已有

| 资产 | 路径 | 框架 | 状态 |
|------|------|------|------|
| Swagger smoke test | `scripts/swagger-smoke-test.ts` | 独立脚本 | 可用，仅 GET，需手动启服务 |
| Swagger E2E test | `scripts/swagger-e2e.ts` | 独立脚本 | 可用，自动启停服务，覆盖全接口 |
| `adminBackend:test` | `package.json` | tsx + node:test | **已修复可用** |
| `adminBackend:test:e2e` | `package.json` | ts-node | 可用 |
| `adminBackend:test:smoke` | `package.json` | ts-node | 可用 |
| fileManagerServer 单测 | `.test/fileManagerServer/` + `src/services/.test/` | `node:test` | 可复用模式 |
| backend 根 vitest.config.ts | `backend/vitest.config.ts` | vitest（未安装） | 不可用 |

### 缺失

| 缺失项 | 说明 |
|--------|------|
| Service 层单元测试 | `mock.module()` 在 CJS 模式下不兼容，需改 ESM 或引入 ts-node ESM loader |
| 测试数据库隔离方案 | E2E 直接连 `birthdaydb_test`（与开发共用） |
| CI test stage | 无任何 CI 配置运行后端测试 |
| 覆盖率配置 | 无 c8/istanbul 配置 |

## 附录 B：Service 层可测性分析

### 按复杂度排序（最适合单元测试的标 ★）

| Service | 行数 | 依赖 | 事务 | ctx 依赖 | 推荐测试方法 |
|---------|------|------|------|---------|-------------|
| ★ DataPermissionService | 291 | 2 repo + 1 schema | 否 | 否 | `buildDataPermissionQuery`（纯逻辑 switch-case）、`getUserDataScope`（scope 最小化） |
| ★ PermissionService | 449 | 5 repo + 3 schema | 否 | 否 | `buildMenuTree`（递归树构建）、`hasPermission`/`hasRole`（成员检查） |
| ★ UserService | 405 | 1 repo + 2 schema | 是 | 否 | `comparePassword`（bcrypt/md5 双模式）、`login`（mock repo+schema）、`updateStatus`（保护逻辑） |
| NavigationService | 290 | 1 repo | 否 | 否 | `normalizeTabLabels`（字段归一化）、`delete`（激活态保护） |
| SystemPageService | 286 | 1 repo | 否 | 否 | `deleteSystemPage`（受保护页面拦截） |
| DecorateService | 280 | 1 repo | 否 | 否 | `parseDecorate`/`stringifyDecorate`（JSON 处理） |
| AuthWeappService | 129 | 2 repo | 否 | 否 | mock 微信 API，测试 `weappLogin` 分支逻辑 |
| ResumeService | 154 | 1 repo | 否 | 否 | `toPlain`（JSON data 解析） |
| ShopService | 115 | 1 repo | 否 | 否 | `formatLocation`（经纬度归一化） |
| UserProfileService | 110 | 1 repo | 否 | **是** | mock ctx，测试 `verifyToken`（JWT 解析） |
| UploadService | 90 | 0 repo | 否 | **是** | `buildPublicUrl`（URL 构建，ctx 未使用） |
| ToolService | 86 | 1 repo | 否 | 否 | mock 翻译 API |
| FakeApiService | 113 | 1 repo | 否 | 否 | 薄封装，低优先级 |
| WeatherForGaodeService | 27 | 0 repo | 否 | 否 | mock 天气 API，极低优先级 |

### 中间件可测性

| 中间件 | 外部依赖 | Mock 复杂度 | 推荐测试场景 |
|--------|---------|------------|-------------|
| rateLimit | 无（纯内存 Map） | 极低 | 窗口计数、429 触发、窗口过期重置 |
| CORS（内联） | 无 | 极低 | OPTIONS→204、自定义 headers、`*` origin |
| loggerMiddleware | 无（log4j） | 极低 | 正常请求日志、异常日志 |
| errorHandler | 无（log4j） | 低 | BusinessError→指定状态码、系统错误→500 |
| jwtMust | MySQL（User.findOne） | 低 | 6 种场景：缺 token / 无效 token / 过期 / 用户不存在 / 无 id / 有效 |
| permissionMust | MySQL（PermissionService） | 中 | 无 token→401、无权限→403、有权限→next() |
| adminMiddleware | MySQL（PermissionService） | 中 | 非 admin→403、admin→next() |
| userMiddleware | MySQL（UserService） | 低 | 无 userId→400、不存在→400、存在→next() |

## 附录 C：实施记录（2026-06-23）

### 已完成

| 项目 | 结果 |
|------|------|
| 修复 `adminBackend:test` 命令 | jest → `tsx --test`，从根目录 `pnpm adminBackend:test` 一键运行 |
| CORS 中间件测试 | 6 case 全通过：`Allow-Origin: *`、OPTIONS→204、自定义 headers、默认 headers、Allow-Methods、next() 调用 |
| errorHandler 中间件测试 | 6 case 全通过：正常通过、BusinessError 400/403、系统错误 500、带 status 的 HTTP 错误、携带 data |
| rateLimit 中间件测试 | 4 case 全通过：首次通过、达到上限 429、不同 IP 独立计数、Retry-After 头 |
| jwtMust 中间件测试 | 3 case 全通过：无 Token→401、无效 Token→401、无 id Token→401 |

### 发现的代码问题（非本次引入）

| 问题 | 位置 | 严重度 |
|------|------|--------|
| `ctxBody` 始终返回 `success: true`（即使错误场景） | `src/utils/index.ts:10` | 中 |
| `Cannot find module 'bcryptjs'` 警告 | `UserService` 依赖未安装 | 低 |
| `errorHandler` 中间件已定义但未在 `app/index.ts` 中挂载 | `src/middleware/errorHandler/` | 低 |
| Service 层测试受 CJS 模式限制 | `mock.module()` 不支持 top-level await | 高（阻塞后续 Service 测试） |
