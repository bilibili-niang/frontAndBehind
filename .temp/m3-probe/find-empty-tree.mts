/**
 * 查找「树大小已知且极小」的资源（含已审），用于定向触发小树删除分支
 *
 * 筛选：fileTree.totalSize < LT（默认 1KB，即 0 或几十字节的真空候选）
 * 输出：id / 是否已审 / 大小 / 文件数 / 树内文件明细（前几个文件的 size）
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   LT=1024 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/find-empty-tree.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { Op } = requireFromApp('sequelize') as typeof import('sequelize')
const LT = Number(process.env.LT || 1024)

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

const rows = (await db.models.Share.findAll({
  where: {
    status: 0,
    'fileTree.totalSize': { [Op.and]: [{ [Op.ne]: null }, { [Op.lt]: LT }] }
  },
  order: [['createdAt', 'DESC']],
  limit: 20,
  attributes: ['id', 'title', 'platform', 'aiReviewStatus', 'fileTree']
})) as any[]

for (const r of rows) {
  const s = r.get({ plain: true })
  const ft = s.fileTree || {}
  // 树里前 3 个文件的 size 明细
  const sizes: number[] = []
  const walk = (n: any) => {
    if (!n || sizes.length >= 3) return
    if (n.type === 'file' && typeof n.size === 'number') sizes.push(n.size)
    ;(n.children || []).forEach(walk)
  }
  walk(ft.tree)
  console.log(
    `${s.id.slice(0, 8)} [${s.aiReviewStatus ?? '未审'}] ${s.platform} totalSize=${ft.totalSize} fileCount=${ft.fileCount} 文件size样本=${JSON.stringify(sizes)} ${JSON.stringify(String(s.title || '').slice(0, 30))}`
  )
}
console.log(`\n共 ${rows.length} 条（status=0 且 totalSize<${LT}；含 JSON null 干扰行——totalSize=null 的是大小未知）`)
process.exit(0)
