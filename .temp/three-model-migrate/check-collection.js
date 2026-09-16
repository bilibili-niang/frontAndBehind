// P4 验证脚本：检查多部影片的 belongs_to_collection（TMDB 外网链路验证，一次性）
const mysql = require('R:/frontAndBehind/backend/node_modules/mysql2/promise')
const https = require('https')

async function main() {
  const c = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project' })
  const [r] = await c.query("SELECT configValue FROM cron_config WHERE configKey = 'tmdb_config'")
  const cfg = JSON.parse(r[0].configValue)
  const first = cfg.fixedIp || 'api.themoviedb.org'
  const HOST = 'api.themoviedb.org'
  const doReq = (host, path) => new Promise((resolve, reject) => {
    https.get({ host, path, servername: HOST,
      headers: { host: HOST, accept: 'application/json', authorization: 'Bearer ' + cfg.accessToken }, timeout: 15000 },
      res => { let b = ''; res.on('data', x => b += x); res.on('end', () => {
        if (res.statusCode >= 400) reject(new Error(res.statusCode + ' ' + b.slice(0, 100))); else resolve(JSON.parse(b))
      }) }
    ).on('error', reject).on('timeout', () => reject(new Error('timeout')))
  })
  const tryBoth = async (path) => {
    try { return await doReq(first, path) } catch { return await doReq(HOST, path) }
  }
  const cases = [
    [1417, 'movie', '潘神的迷宫'], [50839, 'tv', 'Panelák'], [211288, 'tv', '寻踪者'],
    [62, 'tv', 'The Challenge'], [112836, 'tv', '纸钞屋韩版'], [557, 'movie', '蜘蛛侠'], [559, 'movie', '蜘蛛侠2'], [315635, 'movie', '蜘蛛侠英雄归来'],
    [324857, 'movie', '蜘蛛侠平行宇宙'], [569094, 'movie', '蜘蛛侠纵横宇宙'], [102382, 'movie', '超凡蜘蛛侠'],
    [1396, 'tv', '绝命毒师'], [94605, 'tv', 'Archer']
  ]
  for (const [tid, mt, title] of cases) {
    try {
      const j = await tryBoth(`/3/${mt}/${tid}?language=zh-CN`)
      const coll = j.belongs_to_collection
      console.log(`${title}(${tid}) →`, coll ? `合集 ${coll.id} ${coll.name}` : 'null')
    } catch (e) { console.log(`${title}(${tid}) ERR`, e.message.slice(0, 80)) }
    await new Promise(r2 => setTimeout(r2, 300))
  }
  await c.end()
}
main().catch(e => { console.error('ERR:', e.message); process.exit(1) })
