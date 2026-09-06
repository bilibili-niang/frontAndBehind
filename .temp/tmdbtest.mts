// 绕过内部模块，直接用 node https 查 TMDB（凭据从 cron_config 拿）
import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')
require('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
const [cfg] = await conn.query(`SELECT configValue FROM cron_config WHERE configKey='tmdb_config'`)
const raw = cfg[0].configValue; const cfgVal = typeof raw === 'string' ? JSON.parse(raw) : raw
const token = cfgVal.accessToken
const ip = cfgVal.fixedIp
const host = ip || 'api.themoviedb.org'
import https from 'node:https'
const get = (path) => new Promise((resolve, reject) => {
  https.get({ host, path, servername: 'api.themoviedb.org', headers: { host: 'api.themoviedb.org', authorization: 'Bearer ' + token }, timeout: 15000 }, res => {
    let b = ''; res.on('data', c => b += c); res.on('end', () => resolve(JSON.parse(b)))
  }).on('error', reject)
})
const q = encodeURIComponent('钢铁森林')
const movie = await get(`/3/search/movie?query=${q}&language=zh-CN&page=1`)
const tv = await get(`/3/search/tv?query=${q}&language=zh-CN&page=1`)
console.log('movie:', (movie.results||[]).slice(0,3).map(r => ({ id: r.id, t: r.title, d: r.release_date })))
console.log('tv:', (tv.results||[]).slice(0,3).map(r => ({ id: r.id, t: r.name, d: r.first_air_date })))
await conn.end()
