import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const Sequelize = require('sequelize')
const dotenv = require('dotenv')
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })
const seq = new Sequelize(process.env.DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306), dialect: 'mysql', logging: false,
})
const cookie = process.argv[2]
const val = JSON.stringify({ cookie })
const [rows] = await seq.query(`SELECT id FROM cron_config WHERE configKey='quark_play_cookie'`)
if (rows.length) {
  await seq.query(`UPDATE cron_config SET configValue=:v, updatedAt=NOW() WHERE configKey='quark_play_cookie'`, { replacements: { v: val } })
  console.log('cookie updated:', cookie.slice(0, 24))
} else {
  await seq.query(
    `INSERT INTO cron_config (id, configKey, configValue, description, createdAt, updatedAt) VALUES (REPLACE(UUID(),'-',''), 'quark_play_cookie', :v, :d, NOW(), NOW())`,
    { replacements: { v: val, d: '夸克在线播放登录 cookie（QuarkPlayService）' } }
  )
  console.log('cookie inserted:', cookie.slice(0, 24))
}
await seq.close()
