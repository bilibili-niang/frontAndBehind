/** 生产两条错配纠正：家业→275966、疯狂动物城+→114463（dev 已验证的文件证据） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')

const PROD = 'https://api.fight4beauty.com'
const TOKEN = process.env.PROD_TOKEN!

const FIXES = [
  { prodItemId: '199f6d591d30484fb3522b5ddf31c9a6', title: '家业', kind: 'tv', newId: '275966' },
  { prodItemId: '7d50a3165178434f8b8c10b3c337fda2', title: '疯狂动物城+', kind: 'tv', newId: '114463' },
]

async function main() {
  for (const f of FIXES) {
    const type = f.kind === 'tv' ? 'tv' : 'movie'
    const detail = await tmdbMetaService.tmdbGet(`/3/${type}/${f.newId}`, { language: 'zh-CN' })
    const year = Number(String(detail.first_air_date || detail.release_date || '').slice(0, 4)) || null
    const payload = {
      externalId: f.newId,
      title: String(detail.name || detail.title || f.title).slice(0, 200),
      originalTitle: String(detail.original_name || detail.original_title || '').slice(0, 200) || null,
      year,
      posterPath: detail.poster_path ?? null,
      overview: detail.overview || null
    }
    console.log(`[${f.title}] → ${f.newId} = ${payload.title} (${year})`)
    const res = await fetch(`${PROD}/api/admin/share/items/${f.prodItemId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Blade-Auth': TOKEN },
      body: JSON.stringify(payload)
    })
    const d = await res.json()
    console.log('  PUT:', d.success, d.msg)
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
