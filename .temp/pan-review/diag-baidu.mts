import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }
function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return env
}
const env = parseEnv(path.join(appDir, '.env'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const byPlat = await q("SELECT platform, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 GROUP BY platform ORDER BY c DESC") as any[]
  console.log('无树留存按平台:', JSON.stringify(byPlat))
  const byReason = await q("SELECT COALESCE(linkCheckReason,'(空)') r, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 AND platform = 'BAIDU' GROUP BY r ORDER BY c DESC LIMIT 8") as any[]
  console.log('百度无树原因分布:', JSON.stringify(byReason))
  const sample = await q("SELECT id, url, extractCode FROM share WHERE deletedAt IS NULL AND hasTree = 0 AND platform = 'BAIDU' AND linkCheckReason LIKE '%shareid%' LIMIT 1") as any[]
  console.log('样本:', JSON.stringify(sample[0]))
  if (sample[0]) {
    const res = await fetch(sample[0].url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36' }, redirect: 'follow' })
    const html = await res.text()
    console.log('页面 HTTP:', res.status, '长度:', html.length, '最终URL:', res.url.slice(0, 80))
    const checks = {
      '含 surl': /surl/.test(html),
      '含 shareid': /shareid/.test(html),
      '含 uk': /"uk"/.test(html) || /uk=/.test(html),
      '含 yunData': /yunData/.test(html),
      '含 window.shareData': /window\.shareData/.test(html),
      '含 locals.mshare': /locals\.mshare/.test(html),
    }
    console.log('标记检查:', JSON.stringify(checks))
    for (const kw of ['surl', 'shareid', 'shareData']) {
      const i = html.indexOf(kw)
      if (i >= 0) console.log('  ' + kw + ' 上下文: ' + html.slice(Math.max(0, i - 60), i + 100).replace(/\s+/g, ' '))
    }
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
