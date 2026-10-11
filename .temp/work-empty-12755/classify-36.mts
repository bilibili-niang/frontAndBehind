/** 36 条硬骨头逐条分类诊断(只读探测,不写库):
 *  GET 分享页判文案 → 需码则 POST verify 用库内提取码 → errno 分类 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const ids = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-final-36-ids.json', 'utf-8'))
const rows: any[] = await seq.query(
  'SELECT id, title, url, extractCode FROM share WHERE id IN (:ids)',
  { replacements: { ids }, type: 'SELECT' },
)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const INVALID_WORDS = ['链接不存在', '分享已失效', '链接分享已取消', '你访问的页面不存在', '文件已删除', '此链接分享内容可能因为涉及侵权']

async function classify(row: any): Promise<string> {
  const surl = (row.url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/) || [])[1]
  if (!surl) return 'URL无法解析'
  // ① 干净会话 init
  let jar: string[] = []
  try {
    const r1 = await fetch(`https://pan.baidu.com/share/init?surl=${surl}`, { headers: { 'user-agent': UA }, redirect: 'follow' })
    for (const sc of (r1.headers as any).getSetCookie?.() || []) { const p = sc.split(';')[0]; if (p && !p.endsWith('=')) jar.push(p) }
    const html = await r1.text()
    const m = (/<title>([^<]*)<\/title>/).exec(html)
    const title = (m?.[1] || '').replace(/_?免费高速下载.*$|_-?百度网盘.*$/, '').trim()
    if (INVALID_WORDS.some((w) => html.includes(w) || title.includes(w))) return `死链(${title.slice(0, 24)})`
    if (!/请输入提取码|share\/init/.test(r1.url + html.slice(0, 2000))) {
      if (html.includes('shareid') && html.includes('share_uk')) return '无码直出可建树(uk在)'
      return `页面异常(${title.slice(0, 24)})`
    }
  } catch { /* init 失败继续 verify */ }
  // ② verify 库内码
  if (!row.extractCode) return '需码但库内无码'
  try {
    const r2 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
      method: 'POST',
      headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', cookie: jar.join('; ') },
      body: `pwd=${encodeURIComponent(row.extractCode)}`,
    })
    const j = await r2.json().catch(() => null)
    if (!j) return 'verify响应非JSON'
    if (j.errno === 0) return '码对可建树(上次应为频控)'
    if (j.errno === -9 || j.errno === -6) return '码错(库内提取码有误)'
    if (j.errno === -12) return '仍需码'
    if (j.errno === -20 || j.errno === -62) return '频控/安全验证'
    if (j.errno === -21) return '-21列表处罚态'
    if ([105, 2, 4].includes(j.errno)) return '分享已失效(verify)'
    return `errno=${j.errno}`
  } catch (e) { return `verify异常(${(e as Error).message.slice(0, 30)})` }
}

const result: Record<string, string[]> = {}
for (const row of rows as any[]) {
  const cls = await classify(row)
  ;(result[cls] ||= []).push(row.id.slice(0, 8))
  console.log(`${row.id.slice(0, 8)} code=${row.extractCode ?? '-'} → ${cls} :: ${(row.title || '').slice(0, 26)}`)
  await new Promise((r) => setTimeout(r, 2000))
}
console.log('\n=== 分类汇总 ===')
for (const [cls, list] of Object.entries(result)) console.log(`${cls}: ${list.length} 条`)
fs.writeFileSync('R:/frontAndBehind/.temp/work-empty-12755/final36-classify.json', JSON.stringify(result, null, 2))
await seq.close()
