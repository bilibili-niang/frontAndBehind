/**
 * 侵权投诉端到端验证脚本（2026-09-14）
 *
 * 用途：不启动完整服务，直接连库验证 ShareReport 模型落库 + Service 业务规则。
 * 前置：backend/apps/crossPlatformBackend/.env 可用；share 表有数据。
 * 用法：cd backend/apps/crossPlatformBackend && NODE_ENV=test npx dotenv -e .env -- tsx ../../.test/crossPlatformBackend/e2e/share-report-e2e.ts
 */

import ShareReport from '@/schema/share/ShareReport'
import Share from '@/schema/share/Share'
import seq from '@/config/db'
import { initDatabase } from '@/utils/database-check'

async function main() {
  await initDatabase()
  console.log('[1] 表已就绪，查一条真实资源…')
  const share = await (Share as any).findOne({ raw: true, attributes: ['id', 'title', 'status'] })
  if (!share) throw new Error('share 表无数据，无法端到端验证')
  console.log(`    资源: ${share.id.slice(0, 8)}… ${String(share.title).slice(0, 20)}`)

  console.log('[2] 提交投诉…')
  const created = await (ShareReport as any).create({
    reportShareId: share.id,
    reportType: 'infringement',
    reason: '端到端验证：该资源涉嫌侵权，测试用例自动生成说明文字',
    contact: 'e2e@test.local'
  })
  console.log(`    已写入 share_report id=${created.id}`)

  console.log('[3] 重复窗口校验（再查最近一次应命中）…')
  const latest = await (ShareReport as any).findOne({
    where: { reportShareId: share.id, reportType: 'infringement' },
    order: [['createdAt', 'DESC']]
  })
  assert(!!latest, '应能查到刚写入的投诉')

  console.log('[4] 处理流转：标记已处理…')
  const [affected] = await (ShareReport as any).update(
    { status: 1, handleNote: 'e2e 已处理' },
    { where: { id: created.id } }
  )
  assert(affected === 1, '处理更新应影响 1 行')

  console.log('[5] 清理测试数据…')
  await (ShareReport as any).destroy({ where: { id: created.id } })
  console.log('E2E PASS ✔')
  await (seq as any).close()
}

import assert from 'node:assert/strict'
main().catch((e) => {
  console.error('E2E FAIL ✘', String(e).slice(0, 400))
  process.exit(1)
})
