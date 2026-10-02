import { createRequire } from 'node:module'
import fs from 'node:fs'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const rows = await q(`SELECT id, title, platform, status, linkStatus, tmdbMeta, aiReviewResult, fileTree FROM share WHERE deletedAt IS NULL AND aiReviewStatus='suspicious' ORDER BY id`)
console.log('总数:', rows.length)
const byWhy: Record<string, number> = {}
const out: any[] = []
for (const r of rows) {
  const res = r.aiReviewResult || {}
  const why = res.legal === 'suspicious' ? 'legal' : res.match === 'uncertain' ? 'match-unc' : res.match === 'mismatch' ? 'match-mm' : res.sanitized ? 'sanitized' : 'other'
  byWhy[why] = (byWhy[why] || 0) + 1
  // 树签名：扩展名分布 + 顶级目录名（截 3 个）
  let sig = ''
  const tree = r.fileTree?.tree
  if (tree) {
    const exts: Record<string, number> = {}
    const topDirs: string[] = []
    let nFiles = 0
    const walk = (n: any, d: number) => {
      for (const c of n?.children ?? []) {
        if (c.type === 'dir') { if (d === 0 && topDirs.length < 3) topDirs.push(String(c.name).slice(0, 20)); walk(c, d + 1) }
        else { nFiles++; const e = String(c.name).split('.').pop()?.toLowerCase().slice(0, 5) ?? '?'; exts[e] = (exts[e] || 0) + 1 }
      }
    }
    walk(tree, 0)
    sig = `files=${nFiles} ext=[${Object.entries(exts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([e,n])=>e+':'+n).join(',')}] dirs=[${topDirs.join('|')}]`
  }
  out.push({ id: r.id, title: String(r.title).slice(0, 50), st: r.status, why, cat: res.legalCategory ?? null,
    meta: r.tmdbMeta?.title ?? null, legal: res.legal ?? null, legalConf: res.legalConfidence ?? null, sig, note: res.suspectNote ?? null })
}
console.log('原因分布:', JSON.stringify(byWhy))
fs.writeFileSync('R:/frontAndBehind/.temp/ai-identify-10000/suspicious-full.json', JSON.stringify(out, null, 1), 'utf-8')
// 按 why 分组打印（紧凑）
for (const o of out) {
  console.log(`${o.id.slice(0,8)} ${o.why.padEnd(9)} st=${o.st} [${o.cat ?? o.legal ?? '-'}@${o.legalConf ?? '-'}] ${o.title}`)
  if (o.meta) console.log(`           meta:《${o.meta}》`)
  if (o.sig) console.log(`           ${o.sig}`)
}
await conn.end()
