/**
 * P2 洗刷第二步：检测后过审上架 + code 引擎审查（works 提取+富化+建边+违法打回）
 *
 * 前置：probe-pan-links.mts 已跑完（QUARK/ALIYUN/BAIDU 检测+建树）
 * 流程：
 *   1. 捞 status=1 + linkStatus=1(VALID) + 有树 → 批量上架 status=0（分批 500，留台账可回滚）
 *      （VALID 无树的暂不上架——内容不可见且未审查，挂台账等 stale 重探）
 *   2. AiReviewService.runBatch({engine:'code', limit:0, apply:true}) 本地跑：
 *      候选集=上架+aiReviewStatus IS NULL，works 提取 + kind 路由富化 + syncShareItems 建边
 *      + offline_illegal 自动打回下架（预期语义）
 * 用法：../../node_modules/.bin/tsx ../../../.temp/batch-resupply/onshelf-p2.mts [--dry]
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const DRY = process.argv.includes('--dry')
const BASE = new URL('.', import.meta.url)

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const Share = (db as any).models.Share
const { aiReviewService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js')

async function main() {
  // 1. VALID + 有树 + 下架 → 上架候选
  const rows = (await Share.findAll({
    where: {
      status: 1,
      deletedAt: null,
      linkStatus: 1,
      platform: { [Op.in]: ['QUARK', 'ALIYUN', 'BAIDU'] },
      fileTree: { tree: { [Op.ne]: null } }
    },
    attributes: ['id'],
    raw: true
  })) as any[]
  const ids = rows.map(r => String(r.id))
  console.log(`P2 上架候选（VALID+有树）: ${ids.length} 条`)

  if (!DRY) {
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500)
      await Share.update({ status: 0 }, { where: { id: { [Op.in]: chunk } }, fields: ['status'] } as any)
      console.log(`  上架批次 ${Math.floor(i / 500) + 1}: ${chunk.length} 条`)
    }

    // 2. code 引擎审查（候选集自动捞 status=0 + aiReviewStatus IS NULL；apply 违法打回）
    console.log('启动 code 引擎审查（works 提取+富化+建边，量大预计 1-2 小时）…')
    const summary = await aiReviewService.runBatch({ engine: 'code', limit: 0, apply: true, concurrency: 4 })
    console.log('审查汇总:', JSON.stringify(summary.stats))
  } else {
    console.log('（dry：未上架未审查）')
  }

  const prog = JSON.parse(readFileSync(new URL('progress.json', BASE), 'utf-8'))
  prog.p2 = { ...(prog.p2 ?? {}), onshelf: ids.length, reviewed: !DRY, at: new Date().toISOString() }
  writeFileSync(new URL('progress.json', BASE), JSON.stringify(prog, null, 2), 'utf-8')
  process.exit(0)
}
main().catch(e => { console.error('P2 上架失败:', e?.message || e); process.exit(1) })
