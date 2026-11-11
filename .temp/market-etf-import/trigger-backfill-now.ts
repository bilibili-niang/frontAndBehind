/** 触发回填 job 并验证结果（2026-11-11 形态归一修复后补数据） */
const BASE = 'http://127.0.0.1:3279'
const JOB_ID = '1244c94b513a4d4dac421e1f6a34a030'

async function api(path: string, body?: any, token?: string, method?: string) {
  const res = await fetch(BASE + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token, 'Blade-Auth': token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json()
  if (!json.success) throw new Error(`${path} 失败: ${json.msg}`)
  return json.data
}

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' }, undefined, 'POST')
  const t = login.token

  const exec = await api(`/api/cron/jobs/${JOB_ID}/execute`, {}, t, 'POST')
  console.log('execute 结果:', JSON.stringify(exec).slice(0, 500))

  // 回填后落库验证
  const { createRequire } = require('module')
  const path = require('path')
  const appDir = 'Z:/frontAndBehind/backend/apps/crossPlatformBackend'
  const appRequire = createRequire(path.join(appDir, 'package.json'))
  const fs = require('fs')
  const envText = fs.readFileSync(path.join(appDir, '.env.development'), 'utf8')
  const env = Object.fromEntries(envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
  const mysql = appRequire('mysql2/promise')
  const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const [rows] = await conn.execute("SELECT DATE_FORMAT(tradeDate,'%Y-%m-%d') AS d, direction, slot, action, actualChangePct, hit FROM market_outlook ORDER BY tradeDate, direction, slot")
  console.log('\n回填后 market_outlook 全量:')
  for (const r of rows) {
    const state = r.actualChangePct === null ? '仍 pending' : `actual=${r.actualChangePct}% hit=${r.hit === 1 ? '中' : r.hit === 0 ? '失' : 'null'}`
    console.log(`  ${r.d} ${r.direction}/${r.slot} action=${r.action}  ${state}`)
  }
  await conn.end()
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
