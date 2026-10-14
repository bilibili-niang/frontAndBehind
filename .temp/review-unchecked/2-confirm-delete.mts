/**
 * 未审查资源审查 · 阶段 2：二次复检确认 + 硬删除
 *
 * 前置：1-check.mts 已产出 .temp/review-unchecked/check-result.json（首轮判失效 id 清单）。
 * 逻辑：对首轮失效行再跑一轮检测（第二次确认，用户要求「再次确认后硬删」）；
 *       两轮均判 linkStatus=2 才删。删除走 adminBatchRemove（软删）→
 *       adminBatchHardDelete（物理删，仅软删行生效，连带清边），语义与审查页一致。
 *
 * ⚠️ 运行器必须 ts-node（tsx 缺 emitDecoratorMetadata，import ORM 模型链必炸），
 * 且必须复制到 app 根目录执行（跨目录引入分裂模型注册宇宙）：
 *   cp ../../../.temp/review-unchecked/2-confirm-delete.mts ./.tmp-review-delete.mts
 *   npx ts-node --transpile-only --compiler-options '{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' ./.tmp-review-delete.mts
 *   rm ./.tmp-review-delete.mts
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)

const BATCH_CHECK = 100
const BATCH_DELETE = 500
const IN = 'P:/frontAndBehind/.temp/review-unchecked/check-result.json'
const OUT = 'P:/frontAndBehind/.temp/review-unchecked/delete-result.json'

async function main() {
  requireFromApp('module-alias').addAliases({ '@': process.cwd() + '/src' })
  const db = (await import('./src/config/db')).default
  await db.authenticate()
  await db.addModels(Object.values(db.models))

  const { shareLinkCheckService } = await import('./src/service/Share/ShareLinkCheckService/index')
  const svc = shareLinkCheckService as any
  const isRunning = () => svc.isRunning()
  const shareServiceMod = await import('./src/service/Share/ShareService/index')
  const shareService = (shareServiceMod as any).shareService ?? (shareServiceMod as any).default.shareService

  const first = JSON.parse(readFileSync(IN, 'utf8'))
  const candidates: string[] = first.firstPassInvalid ?? []
  log(`首轮失效候选：${candidates.length} 条，开始二次复检`)

  // 1. 二次复检（同样锁让路）
  const confirmStart = new Date()
  let tally = { valid: 0, invalid: 0, error: 0, skipped: 0 }
  for (let i = 0; i < candidates.length; i += BATCH_CHECK) {
    const batch = candidates.slice(i, i + BATCH_CHECK)
    let start = await svc.startJob({ ids: batch, limit: BATCH_CHECK })
    if ((start.reused || (!start.jobId && isRunning()))) {
      log(`检测锁被占，等待 60s 重试（批 ${Math.floor(i / BATCH_CHECK) + 1}）`)
      await new Promise(r => setTimeout(r, 60_000))
      start = await svc.startJob({ ids: batch, limit: BATCH_CHECK })
    }
    if (!start.jobId) { log(`批 ${Math.floor(i / BATCH_CHECK) + 1} 无目标，跳过`); continue }

    while (isRunning()) await new Promise(r => setTimeout(r, 3000))
    const s = svc.state ?? {}
    tally = {
      valid: tally.valid + Number(s.valid ?? 0),
      invalid: tally.invalid + Number(s.invalid ?? 0),
      error: tally.error + Number(s.error ?? 0),
      skipped: tally.skipped + Number(s.skipped ?? 0)
    }
    log(`复检进度 ${Math.min(i + BATCH_CHECK, candidates.length)}/${candidates.length}（本批 valid=${s.valid} invalid=${s.invalid} error=${s.error}）`)
  }

  // 2. 终判：本轮探过且仍为 2（两轮均失效）
  const [after] = await db.query(
    `SELECT id FROM share
     WHERE id IN (${candidates.map(id => `'${id}'`).join(',')})
       AND linkStatus = 2 AND linkCheckedAt > '${confirmStart.toISOString().slice(0, 19).replace('T', ' ')}' AND deletedAt IS NULL`
  ) as any[]
  const confirmed: string[] = after.map((r: any) => r.id)
  log(`二次确认仍失效：${confirmed.length} 条（复检翻白 ${candidates.length - confirmed.length} 条不放行）`)

  // 3. 硬删：软删 → 物理删（分批，语义同审查页）
  let totalDeleted = 0
  let totalOrphanItems = 0
  for (let i = 0; i < confirmed.length; i += BATCH_DELETE) {
    const ids = confirmed.slice(i, i + BATCH_DELETE)
    const soft = await shareService.adminBatchRemove(ids)
    log(`批 ${Math.floor(i / BATCH_DELETE) + 1}：软删 ${soft.deleted}（跳过 ${soft.skipped}）`)
    const res = await shareService.adminBatchHardDelete(ids)
    totalDeleted += res.deleted
    totalOrphanItems += res.orphanItems ?? 0
    log(`批 ${Math.floor(i / BATCH_DELETE) + 1}：硬删 ${res.deleted}（孤儿条目累计 ${totalOrphanItems}）`)
  }

  // 4. 终态核验
  const [check] = await db.query(
    `SELECT SUM(CASE WHEN id IN (${confirmed.map(id => `'${id}'`).join(',')}) THEN 1 ELSE 0 END) removed,
            SUM(CASE WHEN linkStatus = 2 AND deletedAt IS NULL THEN 1 ELSE 0 END) aliveInvalid
     FROM share`) as any[]

  writeFileSync(OUT, JSON.stringify({
    candidatesCount: candidates.length,
    confirmedCount: confirmed.length,
    confirmed,
    revived: candidates.filter((id: string) => !confirmed.includes(id)),
    tally,
    totalDeleted,
    totalOrphanItems,
    verify: check[0],
    finishedAt: new Date().toISOString()
  }, null, 2))
  log(`✓ 完成：候选 ${candidates.length} → 两轮确认失效 ${confirmed.length} → 硬删 ${totalDeleted}（孤儿条目 ${totalOrphanItems}）`)
  log(`终态核验=${JSON.stringify(check[0])}，结果已写 ${OUT}`)
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
