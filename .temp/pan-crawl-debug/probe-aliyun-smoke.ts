/**
 * 阿里云盘分享 API 直连冒烟（Step 6 前置：先确认本机网络可达 + 端点/字段真实形态）
 *
 * 三步（workflow 研究结论，4 份开源实现交叉证实，字段以实测为准）：
 *  1. POST api.alipan.com/adrive/v2/share_link/get_share_by_anonymous {share_id}
 *  2. POST api.alipan.com/v2/share_link/get_share_token {share_id, share_pwd?}
 *  3. POST api.alipan.com/adrive/v3/file/list {share_id, parent_file_id:'root', limit, marker?} + x-share-token
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/probe-aliyun-smoke.ts
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const BASE = 'https://api.alipan.com'
const HEADERS = {
  'content-type': 'application/json',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  origin: 'https://www.alipan.com',
  referer: 'https://www.alipan.com/',
  'x-canary': 'client=web,app=share,version=v2.3.1',
}

async function post(url: string, body: any, extra: Record<string, string> = {}) {
  const res = await fetch(url, { method: 'POST', headers: { ...HEADERS, ...extra }, body: JSON.stringify(body) })
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* 非 JSON */ }
  return { status: res.status, json, text: text.slice(0, 300) }
}

async function main() {
  // 从 DB 捞真实阿里分享链接（含提取码状态）
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  const [rows]: any[] = await conn.query("SELECT id, url, extractCode, title, linkStatus FROM share WHERE platform='ALIYUN' AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT 5")
  await conn.end()
  console.log(`拉到 ${rows.length} 条阿里链接`)

  for (const row of rows) {
    const shareId = row.url.match(/\/s\/([a-zA-Z0-9]+)/)?.[1]
    // URL 里的 %E3%80%82 之类尾巴会破坏 shareId 提取，先 decode
    const decoded = decodeURIComponent(row.url)
    const sid = shareId || decoded.match(/\/s\/([a-zA-Z0-9]+)/)?.[1]
    console.log(`\n===== ${row.id.slice(0, 8)} ${row.url}（提取码=${row.extractCode || '无'}）shareId=${sid} =====`)
    if (!sid) { console.log('shareId 提取失败，跳过'); continue }

    // ① 匿名分享信息
    const info = await post(`${BASE}/adrive/v2/share_link/get_share_by_anonymous`, { share_id: sid })
    console.log(`① get_share_by_anonymous HTTP ${info.status}`)
    console.log('  ', JSON.stringify(info.json)?.slice(0, 400) || info.text)
    if (!info.json) continue

    // ② share_token
    const tokenBody: any = { share_id: sid }
    if (row.extractCode) tokenBody.share_pwd = row.extractCode
    const token = await post(`${BASE}/v2/share_link/get_share_token`, tokenBody)
    console.log(`② get_share_token HTTP ${token.status}`)
    console.log('  ', JSON.stringify(token.json)?.slice(0, 300) || token.text)
    const shareToken = token.json?.share_token
    if (!shareToken) continue

    // ③ 文件列表（根）
    const list = await post(`${BASE}/adrive/v3/file/list`, {
      share_id: sid, parent_file_id: 'root', limit: 20, marker: '',
      order_by: 'name', order_direction: 'ASC',
    }, { 'x-share-token': shareToken })
    console.log(`③ file/list HTTP ${list.status}`)
    if (list.json?.items) {
      console.log(`   next_marker=${JSON.stringify(list.json.next_marker)} punished=${list.json.punished_file_count ?? '-'}`)
      for (const it of list.json.items.slice(0, 5)) {
        console.log(`   - [${it.type}] ${it.name} ${it.type === 'file' ? `(${(it.size / 1048576).toFixed(1)}MB)` : ''}`)
      }
    } else {
      console.log('  ', JSON.stringify(list.json)?.slice(0, 300) || list.text)
    }
  }
}

main().catch(e => { console.error('冒烟失败:', e?.message || e); process.exitCode = 1 })
