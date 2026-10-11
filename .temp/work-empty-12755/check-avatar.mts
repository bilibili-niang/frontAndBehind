import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const items: any[] = await seq.query("SELECT id, groupKey, title FROM share_item WHERE groupKey LIKE 'e:tmdb:3584%'", { type: 'SELECT' })
console.log('条目:', items.map((i) => `${i.groupKey} ${i.title}`).join(' | '))
if (items.length) {
  const edges: any[] = await seq.query('SELECT itemId, shareId FROM share_item_map WHERE itemId IN (:ids)', { replacements: { ids: items.map((i) => i.id) }, type: 'SELECT' })
  const shareIds = [...new Set(edges.map((e) => e.shareId))]
  const shares: any[] = await seq.query(
    `SELECT id, title, platform, status, linkStatus, extractCode, hasTree, url FROM share WHERE id IN (:ids)`,
    { replacements: { ids: shareIds }, type: 'SELECT' },
  )
  for (const s of shares as any[]) console.log(`${s.platform} linkStatus=${s.linkStatus} code=${s.extractCode ?? '-'} hasTree=${s.hasTree} url=${(s.url ?? '').slice(0, 50)} :: ${s.title?.slice(0, 36)}`)
}
await seq.close()
