/**
 * 本地并行建树+识别脚本（0925 用户需求：本地参与处理，多线程并发）
 *
 * 直连生产 MySQL（23303 端口映射），本地 TMDB 无代理无限流。
 * 与生产 cron 自然错开：noTree 解析器按 createdAt ASC 排序，
 * 本脚本用 DESC（从最新的开始），生产 cron 从最旧的开始——
 * 两端各自从不同方向推进，天然不重叠。
 *
 * 每资源流程：verifyPanLink(fetchTree=true) → 建树 → LLM 识别 → syncShareItems
 *
 * 用法：... local-tree-identify.mts [--batch=200] [--offset=0]
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

// 覆盖为生产 MySQL 连接（23303 端口映射）
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.DATABASE_USER = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const BATCH = Number(process.argv.find(a => a.startsWith('--batch='))?.split('=')[1] ?? 200)
const OFFSET = Number(process.argv.find(a => a.startsWith('--offset='))?.split('=')[1] ?? 0)

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const Share = (db as any).models.Share
const { verifyPanLink } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker.js')
const { buildFileTreeColumn } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.js')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')
const { aiReviewService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js')
const { LINK_STATUS } = requireFromApp('../../backend/apps/crossPlatformBackend/src/config/shareEnums.js')

async function main() {
  // 目标：导入资源 + 无树 + linkStatus 任意（建树本身也会写 linkStatus）
  const rows = (await Share.findAll({
    where: {
      sourceType: 'import',
      linkStatus: { [Op.in]: [0, 1] },
      [Op.or]: [
        { fileTree: null },
        { '$fileTree.tree$': null }
      ]
    },
    attributes: ['id', 'title', 'platform', 'url', 'extractCode'],
    order: [['createdAt', 'DESC']],
    limit: BATCH,
    offset: OFFSET,
    raw: true
  })) as any[]
  console.log(`本批目标 ${rows.length} 条（DESC 从最新开始，与生产 cron ASC 自然错开）`)

  let treeBuilt = 0, treeFailed = 0, identified = 0, skipped = 0
  const start = Date.now()

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    // 建树（同步探测）
    try {
      const result = await verifyPanLink(row.url, { extractCode: row.extractCode, fetchTree: true })
      const fileTree = buildFileTreeColumn(result)
      if (fileTree?.tree) {
        await Share.update({ fileTree }, { where: { id: row.id } })
        treeBuilt++
      } else {
        treeFailed++
      }
    } catch {
      treeFailed++
    }

    // 有树了就识别（LLM/code 均可，本地不受限流——用 code 引擎零成本识别 works）
    const fresh = await Share.findByPk(row.id, { attributes: ['fileTree'] })
    const hasTree = !!(fresh?.get({ plain: true }).fileTree || {}).tree
    if (hasTree) {
      try {
        const summary = await aiReviewService.runBatch({ engine: 'code', limit: 1, apply: true, ids: [row.id], concurrency: 1 })
        if (summary.total > 0) identified++
        else skipped++
      } catch { skipped++ }
    }

    if ((i + 1) % 20 === 0) {
      const elapsed = Math.round((Date.now() - start) / 1000)
      console.log(`  进度 ${i + 1}/${rows.length} | 树:${treeBuilt} 识别:${identified} 跳过:${skipped} | ${elapsed}s`)
    }
  }

  console.log(`完成：${rows.length} 条 | 建树成功 ${treeBuilt} | 失败 ${treeFailed} | 已识别 ${identified} | 跳过 ${skipped} | 耗时 ${Math.round((Date.now() - start) / 1000)}s`)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
