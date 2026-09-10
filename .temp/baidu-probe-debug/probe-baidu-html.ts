/**
 * 百度分享页 SSR 形态探测（Step 7 前置：只读实测，不写库）
 *
 * 目的：搞清 DB 真实百度链接的响应形态（不猜字段）：
 *  - 302 去向（/share/init?surl= 提取码页 vs 直出列表页）
 *  - HTML 里有没有 yunData / locals / __INITIAL_STATE__ / shareid / uk / file_list
 *  - 无码分享的列表页 SSR 结构
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/probe-baidu-html.ts
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  // 无码优先（validTexts 命中的是"输入提取码"= 有码；无码的可能直出列表）
  const [rows]: any[] = await conn.query("SELECT id, url, extractCode, linkStatus, LEFT(linkCheckReason,25) reason FROM share WHERE platform='BAIDU' AND deletedAt IS NULL AND linkStatus=1 ORDER BY (extractCode IS NULL OR extractCode='') DESC, createdAt DESC LIMIT 4")
  await conn.end()
  console.log(`拉到 ${rows.length} 条百度链接\n`)

  for (const [i, row] of rows.entries()) {
    console.log(`===== [${i + 1}] ${row.url}（码=${row.extractCode || '无'} reason=${row.reason}）=====`)
    try {
      const res = await fetch(row.url, {
        redirect: 'follow',
        headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9', 'accept-encoding': 'identity', accept: 'text/html' },
        signal: AbortSignal.timeout(12000),
      })
      const html = await res.text()
      const setCookies = res.headers.getSetCookie?.() || []
      console.log(`HTTP ${res.status}  finalUrl=${res.url}  html=${(html.length / 1024).toFixed(0)}KB`)
      console.log(`set-cookie: ${setCookies.map(c => c.split(';')[0]).join(' | ').slice(0, 120)}`)
      const title = html.match(/<title[^>]*>([^<]{1,150})<\/title>/i)?.[1]?.trim()
      console.log(`title: ${JSON.stringify(title)}`)
      // 关键变量探测
      const probes: Array<[string, RegExp]> = [
        ['yunData', /window\.yunData\s*=/],
        ['locals.mset', /locals\.m?set\(/],
        ['__INITIAL_STATE__', /window\.__INITIAL_STATE__|__INITIAL_STATE__\s*[:=]/],
        ['shareid', /shareid["'\s:=]+(\d+)/],
        ['uk', /\buk["'\s:=]+(\d{6,})/],
        ['server_filename', /server_filename/],
        ['file_list', /file_list|fileList/],
        ['bdstoken', /bdstoken["'\s:=]+["']?([0-9a-f]{8,})/],
        ['安全验证', /百度安全验证|wappass/],
        ['输入提取码', /输入提取码/],
      ]
      for (const [name, re] of probes) {
        const m = html.match(re)
        console.log(`  ${name.padEnd(18)} ${m ? '✓ ' + JSON.stringify(m[0].slice(0, 60)) : '✗'}`)
      }
    } catch (e: any) {
      console.log(`异常: ${e?.message || e}`)
    }
    await new Promise(r => setTimeout(r, 1500))
  }
}

main().catch(e => { console.error('失败:', e?.message || e); process.exitCode = 1 })
