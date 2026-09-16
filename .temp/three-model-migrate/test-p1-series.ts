// P1 自测：系列归组 syncSeriesFromCollections（TMDB 外网链路，5 条试跑）
import { filmService } from '@/service/Share/FilmService'
import db from '@/config/db'

async function main() {
  await db.authenticate()
  const r = await filmService.syncSeriesFromCollections(5)
  console.log('归组结果:', JSON.stringify(r))
  const series = await db.query(
    'SELECT id, name, collectionId cid, collectionName, source FROM share_series LIMIT 5',
    { type: db.QueryTypes.SELECT }
  ) as any
  console.log('已建系列:')
  series.forEach((s: any) => console.log(`  ${s.name}（合集 ${s.cid}${s.collectionName ? ' ' + s.collectionName : ''}，source=${s.source}）`))
  await db.close()
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
