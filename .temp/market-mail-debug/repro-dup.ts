/**
 * 最小复现：对 market_news 已存在行 create 完全同键记录，验证撞 uk 后的真实错误形态。
 * 事务内 ROLLBACK，生产库零副作用。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-mail-debug\repro-dup.ts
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
  const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const [rows] = await conn.execute('SELECT source, title, publishedAt, direction, url, summary FROM market_news WHERE id = 170')
  await conn.end()
  const orig: any = rows[0]

  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, { dialect: 'mysql', host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), logging: false, timezone: '+08:00', models: [MarketNews] as any })
  const t = await seq.transaction()
  try {
    await MarketNews.create({ direction: 'bond_dividend_lowvol', source: orig.source, title: orig.title, summary: orig.summary, url: orig.url, publishedAt: orig.publishedAt, multiSourceConfirmed: false, extra: {} }, { transaction: t })
    console.log('意外成功（应撞 uk）')
    await t.rollback()
  } catch (e: any) {
    await t.rollback().catch(() => {})
    console.log('name:', e?.name)
    console.log('message:', JSON.stringify(e?.message))
    console.log('errors[0]:', JSON.stringify((e?.errors || [])[0]))
  } finally {
    await seq.close()
  }
}

main()
