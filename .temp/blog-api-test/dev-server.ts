/**
 * 博客域 API 自测专用 dev 入口（.temp/blog-api-test）
 *
 * 为什么不用 main.ts：其 bootstrap 含「启动时自动执行一次网盘爬取」块（无 env 门），
 * dev 直启会从本机触发一次生产库爬取任务。本入口只做三件事：
 *   1. module-alias 注册 '@' → app src（必须先于一切业务 import 执行）
 *   2. 加载 .env.development → initDatabase()（sync 建 blog_article 表 + editor 角色种子）
 *   3. app.listen(BLOG_TEST_PORT || 3299)
 * 不含：爬取恢复 / 启动爬取 / cron 调度 / 搜索提供者初始化
 */
import { createRequire } from 'node:module'
import path from 'path'

// .temp 在 app 外解析不到 pnpm 依赖（AGENTS §17.14）：统一经 app 的 package.json require
const appRequire = createRequire(path.resolve(process.cwd(), 'package.json'))
const { addAliases } = appRequire('module-alias')
const dotenv = appRequire('dotenv')

addAliases({ '@': path.resolve(process.cwd(), 'src') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
// NODE_ENV_OVERRIDE=production -> prod auth semantics (no loopback bypass) for negative tests
process.env.NODE_ENV = process.env.NODE_ENV_OVERRIDE || 'development'

async function main() {
  const { initDatabase } = await import('@/utils/database-check')
  const { default: app } = await import('@/app')

  await initDatabase()
  const port = Number(process.env.BLOG_TEST_PORT || 3299)
  app.listen(port, '127.0.0.1', () => {
    console.log(`[blog-test] API listening at http://127.0.0.1:${port}`)
  })
}

void main()
