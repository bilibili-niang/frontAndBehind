/**
 * P1 磁力洗刷第一步：导出 1587 条 MAGNET 资源清单 + legal 关键词规则预判
 *
 * 输入：生产库 share 表 platform='MAGNET'（本地直连，先例 local-tree-identify.mts 模式）
 * 预判：复用 backend code 引擎 judgeLegal（纯关键词规则，title + ed2k 发布名）
 * 输出：p1-magnet-review.json（子 agent 审查输入清单）+ 台账 progress.json
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/batch-resupply/export-p1-magnet.mts
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

// 覆盖为生产 MySQL 连接（23303 端口映射；注意 db.ts 用户名键是 USER_NAME，非 DATABASE_USER）
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const Share = (db as any).models.Share
const { judgeLegal } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/CodeReview/legal.js')

function releaseNameOf(url: string): string {
  // ed2k://|file|NAME|SIZE|HASH|/ → 第 3 段；magnet dn= 参数兜底
  if (url.startsWith('ed2k://')) return (url.split('|')[2] || '').trim()
  const m = url.match(/[?&]dn=([^&]*)/i)
  return m ? decodeURIComponent(m[1]) : ''
}

async function main() {
  const rows = (await Share.findAll({
    where: { platform: 'MAGNET' },
    attributes: ['id', 'title', 'url', 'status', 'linkStatus'],
    order: [['createdAt', 'ASC']],
    raw: true
  })) as any[]

  const out = rows.map((r) => {
    const rn = releaseNameOf(String(r.url || ''))
    const legalPre = judgeLegal({ title: String(r.title || ''), treeNames: rn ? [{ name: rn, path: rn }] : [] })
    return {
      id: String(r.id),
      title: String(r.title || ''),
      releaseName: rn,
      status: Number(r.status),
      linkStatus: Number(r.linkStatus),
      legalPre: {
        verdict: legalPre.legal,
        conf: legalPre.legalConfidence,
        category: (legalPre as any).legalCategory ?? null,
        evidence: (legalPre as any).legalEvidence ?? []
      }
    }
  })

  writeFileSync(new URL('./p1-magnet-review.json', import.meta.url), JSON.stringify(out, null, 1), 'utf-8')

  // 台账
  const now = new Date().toISOString()
  const dist = {} as Record<string, number>
  for (const r of out) dist[r.legalPre.verdict] = (dist[r.legalPre.verdict] ?? 0) + 1
  writeFileSync(new URL('./progress.json', import.meta.url), JSON.stringify({
    task: '影巢备份洗刷上架（方案 .docs/09-28/未上架资源洗刷与批量上架方案.md）',
    p0: { shareMaintainOfflineExpire: '已关停（生产 API 改 config）', scopeEvolution: '已 push 191e787f 发版' },
    p1: { exported: out.length, legalPreDist: dist, exportedAt: now, agentReview: 'pending', writeBack: 'pending', onShelf: 'pending' }
  }, null, 2), 'utf-8')

  console.log(`导出 ${out.length} 条 → p1-magnet-review.json`)
  console.log('legal 预判分布:', dist)
  process.exit(0)
}

main().catch((e) => { console.error('导出失败:', e?.message || e); process.exit(1) })
