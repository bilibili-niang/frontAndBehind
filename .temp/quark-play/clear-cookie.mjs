import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const Sequelize = require('sequelize')
const dotenv = require('dotenv')
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })
const seq = new Sequelize(process.env.DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306), dialect: 'mysql', logging: false,
})
await seq.query(`DELETE FROM cron_config WHERE configKey='quark_play_cookie'`)
console.log('quark_play_cookie deleted')
await seq.close()
