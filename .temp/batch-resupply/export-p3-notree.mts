/**
 * P3 洗刷：导出无树平台（天翼/115/其他/移动云盘/123）下架资源清单 → 子 agent 标题级识别
 *
 * 输出：p3-identify-input.tsv（id\tplatform\ttitle，供 agent 分批读取）
 * 台账：progress.json 增 p3 段
 * 用法：../../node_modules/.bin/tsx ../../../.temp/batch-resupply/export-p3-notree.mts
 */
import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const Share = (db as any).models.Share

async function main() {
  const rows = (await Share.findAll({
    where: {
      status: 1,
      deletedAt: null,
      platform: { [Op.in]: ['TIANYI', 'PAN_115', 'OTHER', 'CMCC', 'PAN_123'] },
      aiReviewStatus: null // 未审过的（洗刷幂等）
    },
    attributes: ['id', 'platform', 'title'],
    order: [['platform', 'ASC'], ['createdAt', 'ASC']],
    raw: true
  })) as any[]

  const lines = rows.map(r => `${r.id}\t${r.platform}\t${String(r.title || '').replace(/[\t\r\n]/g, ' ')}`)
  writeFileSync(new URL('./p3-identify-input.tsv', import.meta.url), lines.join('\n'), 'utf-8')

  // 台账
  let prog: any = {}
  try { prog = JSON.parse(readFileSync(new URL('./progress.json', import.meta.url), 'utf-8')) } catch {}
  prog.p3 = { exported: rows.length, exportedAt: new Date().toISOString(), byPlatform: rows.reduce((m: any, r) => { m[r.platform] = (m[r.platform] ?? 0) + 1; return m }, {}), agentIdentify: 'pending', writeBack: 'pending', onShelf: 'pending' }
  writeFileSync(new URL('./progress.json', import.meta.url), JSON.stringify(prog, null, 2), 'utf-8')

  console.log(`P3 导出 ${rows.length} 条 → p3-identify-input.tsv`)
  console.log('平台分布:', prog.p3.byPlatform)
  process.exit(0)
}
main().catch(e => { console.error('导出失败:', e?.message || e); process.exit(1) })
