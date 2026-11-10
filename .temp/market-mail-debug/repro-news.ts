/**
 * 诊断 run 5544「行情落库失败：Validation error」：quotes bulkCreate 已排除（同键覆盖正常），
 * 本脚本针对 upsertNews 复现——取 5544 实采新闻，内存检测字段异常，
 * 再用原版 find-then-write 逻辑在事务内逐条 create，捕获真实错误后 ROLLBACK（生产库零副作用）。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-mail-debug\repro-news.ts
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const { Sequelize } = require('Z:\\frontAndBehind\\backend\\node_modules\\sequelize-typescript') as any
const mysql = require('Z:\\frontAndBehind\\backend\\node_modules\\mysql2\\promise') as any
const MarketNews = require(path.join(appDir, 'src/schema/market/MarketNews')).default

async function main() {
  // 1. 取 5544 新闻实采数据
  const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const [rows] = await conn.execute("SELECT output FROM workflow_run_step WHERE runId = 5544 AND nodeType = 'newsPull'")
  await conn.end()
  const data = typeof rows[0].output === 'string' ? JSON.parse(rows[0].output) : rows[0].output
  const news: any[] = data.news || []
  console.log('新闻条数:', news.length)

  // 2. 内存字段检测
  for (const n of news) {
    if (!n.title) console.log('  [异常] 无 title:', JSON.stringify(n).slice(0, 120))
    if (n.title?.length > 255) console.log('  [异常] title 超长', n.title.length, n.title.slice(0, 50))
    if (n.url?.length > 512) console.log('  [异常] url 超长', n.url.length, n.url.slice(0, 60))
    if (!n.publishedAt) console.log('  [异常] publishedAt 缺失:', n.source, (n.title || '').slice(0, 40))
  }

  // 3. 与库中已有行比对：同 source+title 已存在（会被 find-then-write 跳过）？同 uk 三列已存在？
  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, { dialect: 'mysql', host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), logging: false, timezone: '+08:00', models: [MarketNews] as any })

  const t = await seq.transaction()
  try {
    for (const n of news) {
      if (!n.title) continue
      const existing = await MarketNews.findOne({ where: { source: n.source, title: n.title } as any, transaction: t })
      if (existing) continue
      await MarketNews.create({
        direction: n.direction, source: n.source, title: n.title, summary: n.summary, url: n.url,
        publishedAt: n.publishedAt ? new Date(n.publishedAt) : new Date(),
        multiSourceConfirmed: n.extra?.multiSourceConfirmed === true,
        extra: n.publishedAt ? { ...n.extra } : { ...n.extra, timeIsFetchTime: true }
      } as any, { transaction: t })
    }
    console.log('事务内 40 条全部 create 成功（将回滚）——Validation error 不在 news 环节')
    await t.rollback()
  } catch (e: any) {
    await t.rollback().catch(() => {})
    console.log('复现到错误! name:', e?.name, '| message:', e?.message)
    console.log('fields:', JSON.stringify(e?.fields))
    console.log('errors:', JSON.stringify((e?.errors || []).map((x: any) => ({ message: x.message, type: x.type, path: x.path, value: String(x.value)?.slice(0, 80) }))))
    console.log('sql:', String(e?.sql || '').slice(0, 300))
  } finally {
    await seq.close()
  }
}

main()
