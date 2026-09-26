/** 用库存 id 直查 TMDB 详情：条目是否真实存在 + 标题相似度（区分「首条排序差异」与「真错配」） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')
import * as fs from 'node:fs'

async function main() {
  const list = JSON.parse(fs.readFileSync('../../../.temp/share-item-backfill/tmdb-verify-sample-result.json', 'utf-8'))
  let ok = 0, reallyBad = 0, notFound = 0
  for (const m of list) {
    try {
      const type = m.tmdbName ? 'tv' : 'movie'
      const d = await tmdbMetaService.tmdbGet(`/3/${type}/${m.storedId}`)
      const tmdbTitle = String(d.name || d.title || '')
      const norm = (v: string) => v.toLowerCase().replace(/[\s:：,，.。·-]+/g, '')
      const sim = norm(tmdbTitle).includes(norm(m.title).slice(0, 4)) || norm(m.title).includes(norm(tmdbTitle).slice(0, 4))
      if (sim) { ok++; console.log(`  [OK] ${m.title} → ${type}/${m.storedId} = ${tmdbTitle}`) }
      else { reallyBad++; console.log(`  [BAD] ${m.title} → ${type}/${m.storedId} = ${tmdbTitle}（标题不相关）`) }
    } catch (e) { notFound++; console.log(`  [不存在] ${m.title} → ${m.storedId}`) }
  }
  console.log(`复核：正确 ${ok} / 真错配 ${reallyBad} / id 不存在 ${notFound}`)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
