// 完整复刻新 baiduProber 流程跑单条，逐步打点看 errno=2 从哪步冒出来
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const mysql = req('mysql2/promise')
const dotenv = req('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env') })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
})
const [rows]: any[] = await conn.query(
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND (id LIKE '48082e65%' OR id LIKE '282236bb%')`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
function cleanCode(raw: string | null) { return raw?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null }

for (const row of rows) {
  const surl = row.url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  const code = cleanCode(row.extractCode)!
  console.log(`\n=== ${row.id.slice(0,8)} 码=${code} ===`)
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  const jar = new Map<string,string>()
  const collect = (r: Response) => {
    for (const sc of (r.headers as any).getSetCookie?.() || []) {
      const [pair] = sc.split(';'); const eq = pair.indexOf('=')
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }

  // ① 先摸一次分享页（新代码第一步）
  const r1 = await fetch(row.url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
  collect(r1)
  const html1 = await r1.text()
  console.log('① 分享页 status=', r1.status, 'finalUrl=', r1.url.slice(0, 60))
  console.log('   命中需码?', /share\/init|请输入提取码|输入提取码/.test(r1.url + html1.slice(0, 2000)))

  // ② init 页
  const r2 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
  collect(r2)
  await r2.arrayBuffer()
  console.log('② init 页 ok, jar=', [...jar.keys()].join(','))

  // ③ verify（新代码形态）
  const cookie = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  const r3 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', referer: initUrl, cookie },
    body: `pwd=${code}&vcode=&vcode_str=`,
  })
  collect(r3)
  const vj = await r3.json().catch(() => null)
  console.log('③ verify errno=', vj?.errno, 'randsk=', vj?.randsk ? 'yes' : 'no')

  // ④ 带 BDCLND 重取分享页
  await new Promise(r => setTimeout(r, 300))
  const cookie2 = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  const r4 = await fetch(row.url, { headers: { 'user-agent': UA, cookie: cookie2 }, redirect: 'follow' })
  collect(r4)
  const html4 = await r4.text()
  const t4 = html4.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]
  console.log('④ 内容页 status=', r4.status, 'finalUrl=', r4.url.slice(0, 60))
  console.log('   title=', t4?.slice(0, 50))
  console.log('   shareid?', /shareid:"([^"]+)"/.test(html4), ' share_uk?', /share_uk:"([^"]+)"/.test(html4))

  // ⑤ /share/list 根目录
  const shareid = html4.match(/shareid:"([^"]+)"/)?.[1]
  const uk = html4.match(/share_uk:"([^"]+)"/)?.[1]
  if (shareid && uk) {
    await new Promise(r => setTimeout(r, 400))
    const r5 = await fetch(`https://pan.baidu.com/share/list?shareid=${shareid}&uk=${uk}&page=1&num=100&dir=${encodeURIComponent('/')}&root=1`, {
      headers: { 'user-agent': UA, accept: 'application/json', cookie: [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; '), referer: row.url },
    })
    const d5 = await r5.json().catch(() => null)
    console.log('⑤ list errno=', d5?.errno, ' 条数=', Array.isArray(d5?.list) ? d5.list.length : '-', ' title=', d5?.title?.slice(0, 40))
  }
  await new Promise(r => setTimeout(r, 2500))
}
