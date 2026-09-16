// P2 测试数据（ORM）：造「蜘蛛侠」系列 = D6 人工合并形态（多 TMDB 合集归一），挂已迁移影片
import ShareFilm from '@/schema/share/ShareFilm'
import ShareSeries from '@/schema/share/ShareSeries'
import db from '@/config/db'

async function main() {
  await db.authenticate()
  // 幂等：已存在同名 manual 系列则复用
  const existing = await ShareSeries.findOne({ where: { name: '蜘蛛侠', source: 'manual' } })
  const series = existing ?? await ShareSeries.create({
    name: '蜘蛛侠',
    overview: '蜘蛛侠系列全世代影片（P2 测试数据：多 TMDB 合集人工合并形态）',
    tmdbCollectionIds: [556, 619622],
    source: 'manual',
    status: 0
  } as any)
  console.log('系列:', series.id.slice(0, 8), series.name)

  // 挂真实蜘蛛侠影片（真人电影主行：托比三部曲 + 超凡 + 荷兰弟 + 动画电影）
  const [updated] = await ShareFilm.update(
    { seriesId: series.id },
    {
      where: {
        tmdbId: [557, 559, 1930, 102382, 315635, 324857, 429617, 569094, 969681],
        mediaType: 'movie',
        seasonNumber: 0
      }
    }
  )
  console.log('已挂接影片行数:', updated)

  const films = await ShareFilm.findAll({
    where: { seriesId: series.id },
    attributes: ['tmdbId', 'title', 'year', 'onlineVersionCount'],
    order: [['year', 'ASC']]
  })
  films.forEach((f) => console.log(`  ${f.year} tid=${f.tmdbId} 《${f.title}》 版本${f.onlineVersionCount}`))
  await db.close()
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
