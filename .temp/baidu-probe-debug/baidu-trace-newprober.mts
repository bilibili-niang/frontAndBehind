// 终极归因：import 真实新 baiduProbe，包装 fetchImpl 打印全部请求/响应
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
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND id LIKE '48082e65%'`)
await conn.end()
const row = rows[0]

// tsx 不认 @/ 别名，直接相对导入
const { baiduProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber.ts')

let n = 0
const tracedFetch: typeof fetch = async (input: any, init: any) => {
  n++
  const url = typeof input === 'string' ? input : input.url
  const res = await fetch(input, init)
  const clone = res.clone()
  const bodyHead = (await clone.text()).slice(0, 150).replace(/\s+/g, ' ')
  console.log(`[${n}] ${init?.method || 'GET'} ${url.slice(0, 90)}`)
  console.log(`    req.cookie=${String(init?.headers?.cookie || init?.headers?.Cookie || '(无)').slice(0, 80)}`)
  console.log(`    -> ${res.status} body: ${bodyHead}`)
  return res
}

const code = row.extractCode?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null
console.log(`样本 ${row.url} 码=${code}`)
const out = await baiduProbe(row.url, {
  extractCode: code, fetchTree: true,
  budgetMs: 30000, maxDepth: 100, maxEntries: 2000, pageSize: 50, requestIntervalMs: 400,
  fetchImpl: tracedFetch,
})
console.log('\n结果:', JSON.stringify({ linkStatus: out.linkStatus, reason: out.reason, title: out.title, fileCount: out.fileCount, treeDepth: out.tree ? JSON.stringify(out.tree).length : 0, truncated: out.truncated }, null, 1))
