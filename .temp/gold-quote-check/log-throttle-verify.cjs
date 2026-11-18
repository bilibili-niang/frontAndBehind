/**
 * 日志治理端点自测（不起前端）：验证 illegal_request 10 分钟节流生效。
 * 连打同一随机路径（每次路径同 key？否——用固定路径打多次）+ 另一路径，查库应只落首行。
 */
const { createRequire } = require('module')
const req = createRequire('z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = req('sequelize')
const s = new Sequelize('admin_project', 'root', 'mysql_azHdJz', { host: '122.51.117.18', port: 23303, dialect: 'mysql', timezone: '+08:00', logging: false })

async function main() {
  const BASE = 'http://127.0.0.1:3279'
  const b = await s.query('SELECT COUNT(*) n FROM illegal_request', { type: s.QueryTypes.SELECT })
  console.log('illegal 基线:', JSON.stringify(b[0]))

  // 同一固定非法路径连打 5 次（同 IP+path → 节流后只落 1 行）
  for (let i = 0; i < 5; i++) {
    const r = await fetch(BASE + '/api/nonexistent-throttle-probe')
    console.log('hit' + (i + 1) + ':', r.status)
  }
  await new Promise(res => setTimeout(res, 3000))

  const rows = await s.query(
    "SELECT ip,method,path,createdAt FROM illegal_request WHERE path LIKE '%nonexistent-throttle-probe%' ORDER BY id DESC LIMIT 8",
    { type: s.QueryTypes.SELECT }
  )
  console.log('probe 路径落库行数（期望 1）:', rows.length)
  for (const r of rows) console.log(' ' + r.ip + ' ' + r.method + ' ' + r.path + ' @' + r.createdAt)
  process.exit(0)
}

main().catch(e => { console.error(e.message); process.exit(1) })
