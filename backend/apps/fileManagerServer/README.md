# file-manager-server

Backend server for **Super Utils** — 文件管理本地服务端，基于 Koa 2 + Sequelize + SQLite。

## 技术栈

| 类别   | 技术                                       |
|------|------------------------------------------|
| 运行时  | Node.js >= 18                            |
| 框架   | Koa 2                                    |
| ORM  | Sequelize + sequelize-typescript         |
| 数据库  | SQLite（开发）/ MySQL（生产可选）                  |
| 文档   | koa-swagger-decorator（Swagger JSON 自动生成） |
| 文件监听 | chokidar                                 |
| 进程管理 | tsx（开发热重载）                               |

## 目录结构

```
file-manager-server/
├── config.json              # 应用配置（端口、路径等）
├── package.json
├── tsconfig.json
├── src/
│   ├── main.ts             # 入口：端口抢占 → 初始化数据库 → 启动 Koa
│   ├── app/
│   │   └── koaApp.ts     # Koa 应用创建、中间件组装
│   ├── config/
│   │   └── sequelize.ts   # Sequelize 初始化
│   ├── controller/
│   │   └── koa/          # 控制器（按业务域平铺，待按域拆分）
│   │       ├── FileIndexController.ts
│   │       ├── FileContentSearchController.ts
│   │       ├── HistoryController.ts
│   │       ├── AppConfigController.ts
│   │       ├── ToolsController.ts
│   │       ├── ApiDocsMockController.ts
│   │       └── CompatibilityKoaController.ts
│   ├── router/
│   │   └── koa/
│   │       └── index.ts    # 路由集中注册（待按域拆分）
│   ├── service/            # 业务逻辑层（待建立）
│   ├── services/
│   │   └── databaseService.ts  # SQLite 底层封装（过渡期使用）
│   ├── data/
│   │   └── superutils.db   # SQLite 数据库文件（不提交）
│   └── test/
│       └── runTests.ts
└── dist/                  # 编译产物（不提交 ts 源文件）
```

## 快速开始

### 安装依赖

```bash
cd backend/apps/file-manager-server
pnpm install
```

### 环境变量

| 变量           | 默认值                        | 说明          |
|--------------|----------------------------|-------------|
| `PORT`       | `3000`                     | 服务监听端口      |
| `DB_STORAGE` | `./src/data/superutils.db` | SQLite 文件路径 |
| `NODE_ENV`   | `development`              | 环境标识        |

> 开发环境无需手动创建 `.env`，`dotenv` 会自动加载。

### 开发运行

```bash
pnpm run fileManagerDev
```

启动流程：

1. 端口检查与抢占（自动终止占用进程）
2. 初始化数据库（自动建表 + 迁移）
3. 启动 Koa 应用，加载所有路由

### 生产构建

```bash
pnpm run build   # tsc 编译到 dist/
pnpm run fileManagerStart
```

### 健康检查

```bash
curl http://localhost:3000/api/health
# {"success": true, "status": "ok", "timestamp": "..."}
```

## API 概览

Swagger JSON 自动生成：

```
http://localhost:3000/swagger-json
```

### 业务域与路由前缀

| 业务域    | 路由前缀                   | 说明                                       |
|--------|------------------------|------------------------------------------|
| 文件索引   | `/api/files`           | 文件元数据缓存、分类查询、统计、清理                    |
| 内容检索   | `/api/files/content`   | **2026-08 已停用**（依赖 Everything 全文索引能力，随 Everything 集成移除而停用） |
| 历史记录   | `/api/history`         | 搜索历史、访问历史、调试日志                           |
| 应用配置   | `/api/config`          | window_state、app_config、file_open_config |
| 工具     | `/api/config`          | 计算器、二维码、倒计时（历史遗留路径）                      |
| API 文档 | `/api/config/api-docs` | API 文档与 Mock 路由                          |

> ⚠️ `tools` 和 `api-docs` 域的路由当前错误注册在 `/api/config/` 下，重构后将修正为 `/api/tools/` 和 `/api/api-docs/`。
>
> ⚠️ `searchFiles` / `getFilesByCategory` / `getDirectorySuggestions` / `getFileCounts` 等文件检索接口当前返回空数据，等待后续接入新检索方案。

## 测试

```bash
pnpm run test:api   # 运行 API 测试套件
```

## 注意事项

- **`src/data/superutils.db` 禁止提交**（已在 `.gitignore`）
- 开发环境下，`config.json` 中的 `dataPath` 指向 `server/data/superutils.db`
- 生产环境下，数据库文件存储在 Electron 用户数据目录
- `databaseService.ts` 是过渡期底层封装，**禁止新增业务逻辑**
- 当前分层不符合规范（Controller 直接调用 Repository），正在重构中

## 重构状态

参见 [接口分层重构需求文档](../../.docs/05-31/接口分层重构需求文档.md)
