// M4 回归验证：findShareWorks 新读路径（mediaType 多样性 + extraMeta 透出）
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
req('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default

// 找含非影视 film 行最多的 3 个 share
const rows: any[] = await db.models.ShareFilmMap.findAll({
  include: [{ model: db.models.ShareFilm, as: undefined, where: undefined }],
  limit: 1
}).catch(() => [])
// 无关联模型，走两段查询：book film 的 map → shareId
const bookFilms: any[] = await db.models.ShareFilm.findAll({
  where: { mediaType: ['book', 'comic', 'software', 'course'] },
  attributes: ['id'],
  limit: 200
})
const maps: any[] = await db.models.ShareFilmMap.findAll({
  where: { filmId: bookFilms.map((f: any) => f.id) },
  attributes: ['shareId', 'filmId'],
  limit: 500
})
const shareCount = new Map<string, number>()
for (const m of maps) {
  const sid = (m as any).shareId as string
  shareCount.set(sid, (shareCount.get(sid) ?? 0) + 1)
}
const top = [...shareCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
console.log('含非影视边的样本 share：', top.map(([s, c]) => `${s.slice(0, 8)}…(${c}条)`).join(' '))

for (const [sid] of top) {
  const works = await (new ShareRepository() as any).findShareWorks(sid)
  const kinds = works.map((w: any) => `${w.mediaType}${w.tmdbId <= 0 ? '(伪)' : ''}`)
  const withExtra = works.filter((w: any) => w.extraMeta?.sizeHint || w.extraMeta?.authors)
  console.log(`share=${sid.slice(0, 8)}… works=${works.length} 类型=[${kinds.slice(0, 12).join(', ')}] 带extraMeta=${withExtra.length}`)
  const sample: any = works.find((w: any) => w.extraMeta?.sizeHint)
  if (sample) console.log(`  样本：[${sample.mediaType}] ${String(sample.title).slice(0, 30)} sizeHint=${sample.extraMeta.sizeHint}`)
}
process.exit(0)
