/** 数据修复③：语义层纠错——重建大决战/绝密543 边（正确目录证据）、移除超人/闪电战士错绑边 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

const SHARE = '14466e0a17f9431ab48f537d20b625cb'

async function main() {
  const ShareItemMap = (db as any).models.ShareItemMap
  const ShareItem = (db as any).models.ShareItem

  const byExternal = async (source: string, id: string) =>
    ShareItem.findOne({ where: { externalSource: source, externalId: id }, raw: true })

  // 1. 重建大决战 / 绝密543 边：树内真实目录证据
  const rebuilds = [
    { extId: '128144', title: '大决战', evidence: ['【S码获取更多资源】最全影视网盘资源/电视剧/大决战（电视剧）'] },
    { extId: '107164', title: '绝密543', evidence: ['绝密543'] },
  ]
  for (const r of rebuilds) {
    const item = (await byExternal('tmdb', r.extId)) as any
    if (!item) { console.log(`[缺条目] ${r.title}（tmdb ${r.extId}）——异常，跳过`); continue }
    const [edge, created] = await ShareItemMap.findOrCreate({
      where: { itemId: item.id, shareId: SHARE },
      defaults: { itemId: item.id, shareId: SHARE, evidence: { paths: r.evidence }, contentConfidence: 0.9, status: 0 }
    })
    if (!created) await ShareItemMap.update({ evidence: { paths: r.evidence }, status: 0 }, { where: { id: (edge as any).id } })
    console.log(`[边重建] ${r.title} 证据=${JSON.stringify(r.evidence)}`)
  }

  // 2. 移除错绑边：超人（tmdb 155256，本资源树里没有超人内容）+ 闪电战士（tmdb 592，
  //    Blitz.2024 已正确归属「闪电战」条目）；孤儿条目（无边可挂）删除
  const removeBinds = [
    { extId: '155256', title: '超人', expectVer: '多版本条目，仅移除本资源边' },
    { extId: '592', title: '闪电战士', expectVer: '单资源条目，移除后孤儿删除' },
  ]
  for (const r of removeBinds) {
    const item = (await byExternal('tmdb', r.extId)) as any
    if (!item) { console.log(`[无条目] ${r.title}`); continue }
    const destroyed = await ShareItemMap.destroy({ where: { itemId: item.id, shareId: SHARE } })
    const left = await ShareItemMap.count({ where: { itemId: item.id } })
    if (left === 0) {
      await ShareItem.destroy({ where: { id: item.id } })
      console.log(`[错绑清理] ${r.title}: 边移除 + 孤儿条目删除`)
    } else {
      console.log(`[错绑清理] ${r.title}: 边移除（条目保留，其他资源仍在用）`)
    }
  }

  const left = (await ShareItemMap.findAll({ where: { shareId: SHARE }, raw: true })).length
  console.log(`\n该资源最终边数：${left}`)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
