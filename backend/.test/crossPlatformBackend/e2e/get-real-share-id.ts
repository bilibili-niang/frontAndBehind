/**
 * 真实资源 ID 查询辅助（一次性探针，2026-09-14）
 * 用途：HTTP 端到端验证需要真实 share.id；单条查询输出后即退出。
 */

import Share from '@/schema/share/Share'
import seq from '@/config/db'
import { initDatabase } from '@/utils/database-check'

;(async () => {
  await initDatabase()
  const s = await (Share as any).findOne({ raw: true, attributes: ['id', 'title'] })
  console.log(`REAL_ID=${(s as any)?.id}`)
  console.log(`TITLE=${(s as any)?.title}`)
  await (seq as any).close()
  process.exit(0)
})().catch((e) => {
  console.error('ERR=' + String(e).slice(0, 200))
  process.exit(1)
})
