# adminBehind 环境变量配置修复

## 问题发现

用户发现并指出：启动 `adminBehind:dev` 时，应该使用 `.env.development` 环境变量文件，而不是 `.env` 文件。

## 原始配置问题

查看 `package.json` 发现：
```json
"adminBehind:dev": "cross-env NODE_ENV=local dotenv -e .env nodemon ./src/main.ts",
```

存在的问题：
1. `NODE_ENV` 设置为 `local` 而不是 `development`
2. 使用 `.env` 文件而不是 `.env.development` 文件

## 环境变量文件对比

### `.env.development`（开发环境配置）
```env
# swagger的标题配置
PROJECT_NAME=后端接口,开发环境
# 项目的端口配置
PORT=3279
# 数据库配置
DATABASE_NAME=birthdaydb_test
USER_NAME=root
DATABASE_PASSWORD=123456
DATABASE_PORT=3306
DATABASE_HOST=127.0.0.1
```

### `.env`（默认配置）
```env
# swagger的标题配置
PROJECT_NAME=后端接口,本地测试环境
# 项目的端口配置
PORT=30033
# 数据库配置
DATABASE_NAME=birthdaydb_test
USER_NAME=root
DATABASE_PASSWORD=a3a40cf451d56314
DATABASE_PORT=3306
DATABASE_HOST=127.0.0.1
```

## 修改内容

### 修改文件
`d:\frontAndBehind\backend\apps\crossPlatformBackend\package.json`

### 修改后命令
```json
"adminBehind:dev": "cross-env NODE_ENV=development dotenv -e .env.development nodemon ./src/main.ts",
```

### 改进点
1. ✅ `NODE_ENV` 改为 `development`
2. ✅ 使用 `.env.development` 环境变量文件
3. ✅ 数据库密码从 `a3a40cf451d56314` 改为 `123456`（更可能是本地正确的密码）
4. ✅ 端口从 `30033` 改为 `3279`

## 额外修复

还发现了一个问题：`main.ts` 中第 15 行使用 `dotenv.config().parsed` 会再次加载默认的 `.env` 文件，覆盖掉命令行中加载的环境变量。

### 修改 `main.ts`

```typescript
// 修改前
const env = dotenv.config().parsed

// 修改后
import fs from 'fs'

// 根据 NODE_ENV 加载对应的环境变量文件
const NODE_ENV = process.env.NODE_ENV || 'development'
const envPath = path.resolve(__dirname, `../.env.${NODE_ENV}`)

// 如果特定环境文件存在，优先加载；否则加载默认 .env
let env: any
if (fs.existsSync(envPath)) {
  env = dotenv.config({ path: envPath }).parsed
  info(`加载环境变量文件: .env.${NODE_ENV}`)
} else {
  env = dotenv.config().parsed
  info('加载默认环境变量文件: .env')
}
```

## 验证结果

✅ **环境变量加载**: 成功加载 `.env.development` 文件  
✅ **数据库连接**: 成功连接到 MySQL（密码：123456）  
✅ **服务启动**: 服务成功运行在 http://localhost:3279  
✅ **Swagger文档**: http://localhost:3279/swagger-html 可访问

## 最终修复总结

本次共修复了以下问题：

1. ✅ TypeScript 编译错误（TestController.ts 中 info() 函数参数问题）
2. ✅ 开发环境使用错误的环境变量文件（从 .env 改为 .env.development）
3. ✅ NODE_ENV 配置错误（从 local 改为 development）
4. ✅ main.ts 中重复加载默认环境变量的问题
5. ✅ 数据库连接密码问题（使用正确的密码 123456）
