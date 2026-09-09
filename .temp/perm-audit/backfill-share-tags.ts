/**
 * 标签存量回填（一次性；可重复执行，幂等）
 *
 * 规则：
 * 1. 全部未删除资源 → 网盘资源
 * 2. tmdbMeta.mediaType = movie → 影片；tv → 剧集
 * 3. tmdbMeta.genres 含"动画" → 追加 动漫
 * 4. fileTree 含 pdf/epub/mobi/azw3 → 追加 电子书
 */
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

console.log('[env]', { USER_NAME: !!process.env.USER_NAME, HOST: process.env.DATABASE_HOST, PORT: process.env.DATABASE_PORT, DB: process.env.DATABASE_NAME, CWD: process.cwd() })
import Share from '@/schema/share/Share'
import { shareTagService } from '@/service/Share/ShareTagService'

const EBOOK_EXTS = ['pdf', 'epub', 'mobi', 'azw3']

const hasEbookFile = (tree: any): boolean => {
  if (!tree) return false
  const walk = (node: any): boolean => {
    if (!node) return false
    const name = String(node.name ?? '')
    if (EBOOK_EXTS.some(ext => name.toLowerCase().endsWith(`.${ext}`))) return true
    return (node.children ?? []).some(walk)
  }
  return walk(tree)
}

async function main() {
  const shares = await Share.findAll({ where: { deletedAt: null } as any })
  console.log(`待处理资源: ${shares.length}`)

  const stats = { 网盘资源: 0, 影片: 0, 剧集: 0, 动漫: 0, 电子书: 0 }
  for (const share of shares) {
    const plain: any = share.get({ plain: true })
    const tagNames: string[] = ['网盘资源']

    const tmdb = plain.tmdbMeta
    if (tmdb?.mediaType === 'movie') tagNames.push('影片')
    if (tmdb?.mediaType === 'tv') tagNames.push('剧集')
    if (Array.isArray(tmdb?.genres) && tmdb.genres.includes('动画')) tagNames.push('动漫')
    if (hasEbookFile(plain.fileTree?.tree)) tagNames.push('电子书')

    for (const name of [...new Set(tagNames)]) {
      const tag = await shareTagService.ensureTagByName(name)
      if (!tag?.id || !plain.id) {
        console.log('[debug]', { name, tagId: tag?.id, tagType: typeof tag, shareId: plain.id })
        process.exit(1)
      }
      await shareTagService.mapShareToTag(plain.id, tag.id)
      stats[name as keyof typeof stats]++
    }
  }
  console.log('回填完成（挂载次数，已存在跳过不计）:', JSON.stringify(stats))

  // 抽样验证
  const sample = await shareTagService.getTagsForShares((shares.slice(0, 3) as any[]).map(s => s.id))
  for (const [shareId, tags] of sample) {
    console.log(`  样例 ${shareId.slice(0, 8)}…: [${tags.map(t => t.name).join(', ')}]`)
  }
  process.exit(0)
}

main().catch(err => {
  console.error('回填失败:', err)
  process.exit(1)
})
