// P4 自测：系列归组 syncSeriesFromCollections（TMDB 外网链路，limit=60 试跑，会命中蜘蛛侠等合集影片）
import { filmService } from '@/service/Share/FilmService'
import db from '@/config/db'

async function main() {
  await db.authenticate()
  const r = await filmService.syncSeriesFromCollections(60)
  console.log('归组结果:', JSON.stringify(r))
  const series = await db.query(
    'SELECT id, name, collectionId, collectionName, source FROM share_series LIMIT 20',
    { type: db.QueryTypes.SELECT }
  ) as any
  console.log('已建系列:')
  series.forEach((s: any) => console.log(`  ${s.name}（合集 ${s.collectionId} ${s.collectionName ?? ''}，source=${s.source}）`))
  await db.close()
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
