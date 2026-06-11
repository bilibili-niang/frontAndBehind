# crossPlatformBackend

基于 Koa + TypeScript + Sequelize + Swagger 的后端服务。

## 项目信息

| 项 | 值 |
|---|---|
| 项目名称 | crossPlatformBackend |
| 包名 | @pkg/koa-api |
| 运行端口 | 30033 |
| 运行环境 | production |
| 数据库 | MySQL (birthdaydb_test) |

## 快速启动

### 方式一：PM2 管理（推荐，生产环境）

```bash
# 进入项目目录
cd /www/wwwroot/frontAndBehind/backend/apps/crossPlatformBackend

# 启动服务
pm2 start ecosystem.config.cjs

# 查看状态
pm2 status

# 查看日志
pm2 logs crossPlatformBackend

# 重启服务
pm2 restart crossPlatformBackend

# 停止服务
pm2 stop crossPlatformBackend
```

### 方式二：直接运行（开发/调试）

```bash
# 进入项目目录
cd /www/wwwroot/frontAndBehind/backend/apps/crossPlatformBackend

# 构建
pnpm build

# 启动
pnpm start
# 或
node dist/src/main.js
```

### 方式三：Nodemon 监听（开发）

```bash
cd /www/wwwroot/frontAndBehind/backend/apps/crossPlatformBackend
pnpm prod
```

## 项目结构

```
crossPlatformBackend/
├── src/                    # 源码目录
│   ├── main.ts            # 入口文件
│   ├── app/               # Koa 应用配置
│   ├── controller/        # 控制器
│   ├── service/           # 业务逻辑
│   ├── repository/        # 数据访问
│   ├── schema/            # 数据模型
│   ├── router/            # 路由
│   ├── middleware/        # 中间件
│   ├── config/            # 配置文件
│   └── utils/             # 工具函数
├── dist/                   # 构建产物
│   └── src/main.js        # 入口文件（构建后）
├── .env                    # 环境变量配置
├── ecosystem.config.cjs    # PM2 配置文件
├── package.json
└── tsconfig.json
```

## 接口文档

服务启动后，访问 Swagger 文档：

```
http://localhost:30033/swagger-html
```

## Webhook 自动部署

项目配置了 Git Webhook 自动部署，脚本位置：

```
/www/wwwroot/frontAndBehind/.docs/6-11/webhook.sh
```

部署流程：
1. Git 拉取最新代码
2. 安装依赖
3. 构建公共包 (@behind/common + @behind/utils)
4. 构建 crossPlatformBackend
5. PM2 重启服务

## 常用命令

```bash
# 安装依赖
pnpm install

# 构建
pnpm build

# 代码检查
pnpm lint

# 类型检查
pnpm typecheck

# 数据库迁移
pnpm db:migrate

# 数据库种子
pnpm db:seed
```

## 注意事项

1. **构建产物路径**：入口文件在 `dist/src/main.js`，不是 `dist/main.js`
2. **端口配置**：在 `.env` 文件中修改 `PORT` 变量
3. **数据库配置**：在 `.env` 文件中修改数据库连接信息
4. **PM2 配置**：每次 webhook 部署会自动生成 `ecosystem.config.cjs`，确保路径正确

## 故障排查

### 服务启动失败
```bash
# 查看 PM2 日志
pm2 logs crossPlatformBackend --lines 100

# 检查 .env 文件是否存在
ls -la .env

# 检查构建产物
ls -la dist/src/main.js
```

### 数据库连接失败
```bash
# 检查 MySQL 服务状态
systemctl status mysql

# 检查 .env 中的数据库配置
cat .env | grep DATABASE
```
