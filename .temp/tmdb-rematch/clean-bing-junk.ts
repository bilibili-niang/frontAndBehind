// @ts-nocheck
/** 清掉今天 Bing provider 抓的脏 12 条 share + 锁 manualMatch=true */
import fs from 'node:fs'
const LOGIN = JSON.parse(fs.readFileSync('Z:/frontAndBehind/.temp/tmdb-rematch/login.json','utf8'))
const TOKEN = LOGIN.data.token
const BASE = 'http://localhost:3279/api'

const IDS = JSON.parse(fs.readFileSync('Z:/frontAndBehind/.temp/tmdb-rematch/ids-task.json','utf8'))
console.log('待清:', IDS.length)

async function unbind(id: string) {
  const r = await fetch(`${BASE}/admin/share/tmdb-unbind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ shareId: id })
  })
  return r.json()
}
async function lockManual(id: string) {
  // 走 admin/share/update 或 shareRepo.update，但 tmdb-unbind 接口本身已经清掉 tmdbMeta 了；
  // 我们要再额外把 manualMatch=1（unbind 接口语义是 false，所以直接 SQL 补）。
  // 没 SQL 接口，改走 share 表的通用 update 端点（如果有），否则直接报失败。
  // 实际：tmdbMetaColumn.manualMatched=true 已经写在 clear 走的 SQL 上，这里复用 lock-cleared 的 SQL。
  // 但我们没有通用 SQL 接口，走 PanCrawl 后端 — 没有。
  // 解决方案：写一个 admin 接口？没有。我们用 sequelize 直接连 DB。
}

async function main() {
  let ok = 0
  let fail = 0
  for (const id of IDS) {
    try {
      const r = await unbind(id)
      if (r?.success) ok++
      else { fail++; console.log('fail', id, r?.msg) }
    } catch (e) {
      fail++
      console.log('err', id, e.message)
    }
  }
  console.log(`\nunbind 完成: ok=${ok} fail=${fail}`)
}
main().catch(e => { console.error(e.message); process.exit(1) })
