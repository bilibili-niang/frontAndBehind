本轮仅完成 Admin 后端只读探索，不执行代码修改、构建、测试或提交。

已确认的后端地图：
1. 工作区与启动命令
   - `backend/` 是 pnpm workspace，包含 `packages/*` 与 `apps/*`。
   - 根脚本通过 `pnpm --filter @pkg/koa-api` 管理 Admin 后端，主要命令为 `adminBackend:dev`、`adminBackend:prod`、`adminBackend:start`、`adminBackend:build`、`adminBackend:test`，见 `backend/package.json:5-22`。
   - Admin 包位于 `backend/apps/crossPlatformBackend/`，技术栈为 Koa 2、TypeScript、Sequelize/Sequelize-TypeScript、MySQL、JWT、Swagger Decorator、Zod。

2. 启动链路
   - `src/main.ts:16-36` 根据 `NODE_ENV` 加载 `.env.<env>` 或 `.env`，注册全局错误处理器。
   - `src/main.ts:68-89` 的 `bootstrap` 顺序为 `initDatabase()` → 按 `CRON_ENABLED` 动态启动 `@/service/Cron` → `startServer()`。
   - `src/utils/database-check.ts` 会先认证数据库，再执行 `sequelize.sync({ alter: true })`，随后初始化管理员、角色、导航、系统页面、用户角色和权限种子数据。

3. Koa 应用装配
   - `src/app/index.ts:37-115` 创建 Koa，依次挂载 multipart 请求体解析、日志、CORS、JWT 解析、静态资源、上传/视频/小程序资源和主路由/API 路由。
   - 主路由之后有 mini-app 与 yesong-admin 的 SPA fallback，最后提供全局错误监听与 404 响应，见 `src/app/index.ts:117-204`。
   - 当前 CORS 设置为允许任意 Origin，并开放 `Authorization`、`Blade-Auth` 等请求头，属于需要重点关注的部署配置。

4. 路由与业务模块
   - `src/router/index.ts:3-50` 聚合 authWeapp、dataPermission、decorate、fakeApi、icons、menu、navigation、permission、resume、resume-public、role、seo、seo-protocol、share、static、systemPage、tool、upload、user、userProfile、weather 共 21 类路由。
   - 目录分层为 `controller/`、`service/`、`repository/`、`schema/`、`dto/`、`router/`、`middleware/`、`config/`、`migrations/`、`seeders/`。
   - Repository 有 `BaseRepository` 通用分页、增删改查能力；Schema 使用 Sequelize 模型；Controller 主要负责参数接收、调用 Service 和写响应。

5. 认证授权
   - `src/middleware/jwtMiddleware.ts:8-29` 是可选 JWT 解析，携带 Token 时解析并查询用户，失败时交给后续路由处理。
   - `jwtMust` 位于同文件 `:31-62`，对需要登录的路由执行 Token、用户存在性和有效期校验，失败返回 401。
   - `src/middleware/permission/index.ts` 提供权限/角色元数据与中间件；权限不足返回 403。用户路由示例见 `src/router/user/index.ts`，创建、删除、角色和密码等操作按权限保护。
   - JWT 默认过期时间为 48h；密钥存在默认回退值，生产环境应确保环境变量覆盖。

6. 数据库与响应契约
   - `src/config/db.ts:27-95` 使用 MySQL，数据库名优先取 `DATABASE_NAME`，默认按环境使用 `birthdayDb_test` 或 `birthdayDb`；连接池最大 5，连接超时 5 秒。
   - 当前显式注册 User、Role、Permission、Menu、Navigation、Resume、Share、SEO、系统页等 22 个模型。
   - 统一响应由 `@behind/utils` 的 `response.ts` 和 crossPlatformBackend 的 `ctxBody` 共同封装为 `{ code, success, msg, data }`；错误响应额外带 `issues/detail`。
   - 全仓 Admin 源码未发现 Redis/ioredis 客户端或 Redis 配置；限流是进程内实现，不能按 Redis 限流描述。

7. 测试与注意点
   - Admin 测试主要在 `backend/.test/crossPlatformBackend/unit/`，覆盖 JWT、CORS、错误处理、限流及多个 Service；包脚本实际使用 `tsx --test`，不是 Vitest。
   - `example/` 未参与本次探索范围，也未修改；当前工作区原有未跟踪 `.docs/08-24/` 未触碰。
   - 后续若进入开发，建议优先核对数据库 `sync({ alter: true })`、宽松 CORS、JWT 默认密钥、启动脚本中迁移文件路径，以及测试脚本与实际测试目录的一致性。