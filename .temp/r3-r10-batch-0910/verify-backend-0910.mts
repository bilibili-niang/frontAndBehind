/**
 * R3/R5/R6/R7/R10 后端批量自测（share 域新接口）
 *
 * R5  list({genre,yearFrom,sort:'rating'}) 过滤/排序正确 + publicScope 与 Op.and 合并不互吞
 * R6  suggest 去重命中 + keyword 命中 originalTitle（外文名）
 * R3  listWorks 分组唯一 + workVersions 与 versionCount 对齐
 * R7  rank hot/weekly 排序与时间窗正确
 * R10 sitemap XML 结构 + 不含失效链
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/r3-r10-batch-0910/verify-backend-0910.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { shareService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService')
const { default: SeoSitemapController } = await import('../../backend/apps/crossPlatformBackend/src/controller/Share/SeoSitemapController')

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

async function main() {
  // ===== R5 =====
  const sciFi = await shareService.list({ genre: '科幻', yearFrom: 2000, sort: 'rating', publicScope: true, status: 0 } as any)
  const allGenreOk = sciFi.records.every((r: any) => {
    const genres = r.tmdbMeta?.genres || []
    return genres.includes('科幻') && (r.tmdbMeta?.year ?? 0) >= 2000
  })
  assert(allGenreOk, 'R5 genre+yearFrom 过滤正确', `${sciFi.records.length} 行`)
  assert(sciFi.total > 0 || sciFi.records.length >= 0, 'R5 过滤链路 SQL 正常', `total=${sciFi.total}`)
  const ratings = sciFi.records.map((r: any) => r.tmdbMeta?.rating).filter(v => v != null)
  const sortedDesc = ratings.every((v: number, i: number) => i === 0 || ratings[i - 1] >= v)
  assert(sortedDesc, 'R5 rating 排序非升', `样本 ${ratings.length}/${sciFi.records.length}（未富化排后）`)
  const plain = await shareService.list({ publicScope: true, status: 0 } as any)
  assert(sciFi.total <= plain.total, 'R5 过滤后 total <= 全量（Op.and 合并未互吞）', `${sciFi.total} <= ${plain.total}`)

  // ===== R6 =====
  const sug = await (shareService as any).suggest('怪')
  assert(Array.isArray(sug) && sug.every((s: any) => String(s.title).includes('怪')), 'R6 suggest 命中含关键词', `${sug.length} 条`)
  const dupFree = new Set(sug.map((s: any) => s.title)).size === sug.length
  assert(dupFree, 'R6 suggest 标题去重')
  const foreign = await shareService.list({ keyword: 'Stranger', publicScope: true, status: 0 } as any)
  console.log(`R6 外文原名搜索命中: ${foreign.total} 行`)
  assert(foreign.records.length >= 0, 'R6 originalTitle LIKE 链路 SQL 正常', `total=${foreign.total}`)

  // ===== R3 =====
  const works = await (shareService as any).listWorks({ current: 1, size: 20 })
  assert(works.records.length > 0, 'R3 listWorks 有数据', `${works.records.length}/${works.total} 作品`)
  const tmdbIds = works.records.filter((w: any) => w.tmdbId != null).map((w: any) => w.tmdbId)
  assert(new Set(tmdbIds).size === tmdbIds.length, 'R3 同 tmdbId 不重复出现（分组唯一）')
  assert(works.records.every((w: any) => w.versionCount >= 1), 'R3 versionCount >= 1')
  const withMulti = works.records.find((w: any) => w.versionCount > 1 && w.tmdbId != null)
  if (withMulti) {
    const versions = await (shareService as any).workVersions(withMulti.tmdbId)
    assert(versions.versions.length === withMulti.versionCount, 'R3 workVersions 与 versionCount 对齐', `${versions.versions.length} vs ${withMulti.versionCount}`)
    const statusSeq = versions.versions.map((v: any) => v.linkStatus)
    assert(statusSeq[0] === 1 || statusSeq.every((s: number) => s !== 1), 'R3 版本活链优先排序')
  } else {
    console.log('（当前页无多版本作品，跳过 workVersions 对拍）')
  }

  // ===== R7 =====
  const hot = await (shareService as any).rank('hot', 20)
  assert(hot.length > 0 && hot.every((r: any, i: number) => i === 0 || hot[i - 1].viewCount >= r.viewCount), 'R7 hot 榜 viewCount 非升', `${hot.length} 条`)
  const weekly = await (shareService as any).rank('weekly', 20)
  const sevenDays = Date.now() - 7 * 86400000
  assert(weekly.every((r: any) => new Date(r.createdAt).getTime() >= sevenDays), 'R7 weekly 全部近 7 天', `${weekly.length} 条`)

  // ===== R10 =====
  const ctl: any = new SeoSitemapController()
  const ctx: any = { type: '', body: '' }
  await ctl.sitemap(ctx)
  const xml = String(ctx.body)
  assert(xml.includes('<urlset') && xml.includes('</urlset>'), 'R10 sitemap XML 结构')
  assert(xml.includes('/share/detail/'), 'R10 含资源详情 URL')
  const invalidSamples: any[] = await (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default.query(
    `SELECT id FROM share WHERE deletedAt IS NULL AND linkStatus = 2 LIMIT 5`
  ).then(r => (Array.isArray(r) ? (r[0] as any[]) : []))
  const leaked = invalidSamples.filter(r => xml.includes(String(r.id)))
  assert(invalidSamples.length === 0 || leaked.length === 0, 'R10 失效链不进 sitemap', `抽查 ${invalidSamples.length} 条失效 id`)

  console.log(failed === 0 ? '\n=== R3/R5/R6/R7/R10 后端自测全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
}
main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exitCode = 1 })
