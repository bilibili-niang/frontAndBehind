/** 临时验证：把聚合窗口 KV market_event_batch_last_time 设为今日 00:00（构造增量验证聚合链路，用完即删） */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env = Object.fromEntries(envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
const appRequire = createRequire(path.join(appDir, 'package.json'))

async function main() {
  const { Sequelize } = appRequire('sequelize')
  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', timezone: '+08:00', logging: false
  })
  const todayStart = new Date(Date.now() + 8 * 3600 * 1000)
  todayStart.setUTCHours(0, 0, 0, 0)
  const ms = todayStart.getTime() - 8 * 3600 * 1000
  await seq.query(
    "INSERT INTO cron_config (id, configKey, configValue, description, createdAt, updatedAt) VALUES (?, 'market_event_batch_last_time', ?, '新闻聚合研判上次成功分析时点（毫秒时间戳）', ?, ?) ON DUPLICATE KEY UPDATE configValue = VALUES(configValue)",
    { replacements: [Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(''), JSON.stringify(ms), new Date().toISOString().slice(0, 19).replace('T', ' '), new Date().toISOString().slice(0, 19).replace('T', ' ')] }
  )
  console.log('window set to', new Date(ms).toISOString())
  await seq.close()
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
