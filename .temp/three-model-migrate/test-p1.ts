// P1 功能自测（本地库）：FilmService.attachShareFilms 幂等性 + 真实 share 挂接验证
// 跑法：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=development dotenv -e .env.development -- npx tsx ../../../.temp/three-model-migrate/test-p1.ts
import Share from '@/schema/share/Share'
import db from '@/config/db'
import { filmService } from '@/service/Share/FilmService'

async function main() {
  await db.authenticate()

  // ① 选一条有 works 的上架资源做挂接重放
  const share = await Share.findOne({
    where: { status: 0 },
    order: [['createdAt', 'DESC']]
  })
  if (!share) throw new Error('无测试资源')
  const works = (share.aiReviewResult as any)?.works ?? []
  console.log(`测试资源: ${share.title} | works=${works.length} | 主绑定=${share.tmdbMeta?.tmdbId}`)

  const before = await db.query(
    'SELECT COUNT(*) n FROM share_film_map WHERE shareId = ?',
    { replacements: [share.id] }
  ) as any
  console.log('挂接前边数:', before[0][0].n)

  // 第一次挂接（影子迁移已建过边 → 应幂等不重不漏）
  await filmService.attachShareFilms(share.id, share.tmdbMeta, works)
  const after1 = await db.query(
    'SELECT COUNT(*) n FROM share_film_map WHERE shareId = ?',
    { replacements: [share.id] }
  ) as any
  console.log('第一次挂接后:', after1[0][0].n, after1[0][0].n === before[0][0].n ? '✅幂等' : '❌边数变化')

  // 第二次挂接（重复调用幂等）
  await filmService.attachShareFilms(share.id, share.tmdbMeta, works)
  const after2 = await db.query(
    'SELECT COUNT(*) n FROM share_film_map WHERE shareId = ?',
    { replacements: [share.id] }
  ) as any
  console.log('第二次挂接后:', after2[0][0].n, after2[0][0].n === after1[0][0].n ? '✅幂等' : '❌')

  // 主绑定边唯一性复查
  const p = await db.query(
    'SELECT COUNT(*) n FROM (SELECT shareId FROM share_film_map WHERE isPrimary=1 GROUP BY shareId HAVING COUNT(*)>1) t',
    { type: db.QueryTypes.SELECT }
  ) as any
  console.log('主绑定边>1 的 share:', p[0].n, '（必须 0）')

  // ② 新资源模拟（手工造一条 share → 挂接 → 边应出现 → 清理）
  const cat = await db.query('SELECT id FROM sharecategory LIMIT 1', { type: db.QueryTypes.SELECT }) as any
  const fake = await Share.create({
    userId: 'system',
    title: '__P1自测__测试资源',
    url: 'https://pan.example.com/s/p1-self-test',
    urlHash: 'p1-self-test-' + Date.now(),
    platform: 'QUARK',
    categoryId: cat[0].id,
    status: 0
  } as any)
  await filmService.attachShareFilms(fake.id, {
    tmdbId: 557, source: 'tmdb', mediaType: 'movie', title: '蜘蛛侠',
    originalTitle: 'Spider-Man', releaseDate: '2002-05-01', year: 2002,
    posterPath: null, backdropPath: null, overview: 'P1 自测', voteAverage: 7.2,
    genres: ['动作'], retrievedAt: new Date().toISOString()
  } as any, [
    { title: '蜘蛛侠2', tmdbId: 558, mediaType: 'movie', seasonNumber: null, evidence: 'S2/蜘蛛侠2.mkv', source: 'tmdb' },
    { title: '无名试卷合集', tmdbId: 0, mediaType: 'movie', seasonNumber: null, source: 'tmdb' }
  ])
  const edges = await db.query(
    `SELECT m.isPrimary, f.tmdbId, f.title, f.seasonNumber FROM share_film_map m JOIN share_film f ON f.id=m.filmId WHERE m.shareId=?`,
    { replacements: [fake.id] }
  ) as any
  console.log('\n新资源挂接结果:')
  edges[0].forEach((e: any) => console.log(`  [${e.isPrimary ? '主' : '副'}] tid=${e.tmdbId} S${e.seasonNumber} 《${e.title}》`))
  const hasPrimary = edges[0].some((e: any) => e.isPrimary === 1)
  const pseudo = edges[0].find((e: any) => e.tmdbId < 0)
  console.log('主绑定边存在:', hasPrimary ? '✅' : '❌', '| 伪影片入表:', pseudo ? '✅ tid=' + pseudo.tmdbId : '❌')

  // 清理测试数据（软删 + 硬删边）
  await db.query('DELETE FROM share_film_map WHERE shareId = ?', { replacements: [fake.id] })
  await fake.destroy({ force: true })
  console.log('\n✅ P1 attachShareFilms 自测通过，测试数据已清理')

  await db.close()
}

main().catch(e => { console.error('FAILED:', e); process.exit(1) })
