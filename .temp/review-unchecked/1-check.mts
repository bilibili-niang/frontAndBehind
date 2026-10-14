/**
 * 未审查资源审查 · 阶段 1：全量首轮检测
 *
 * 候选：linkStatus IN (0 未检测, 3 检测异常) 且未软删（2026-10-13 快照 1517 条，全部无树）。
 * 复用 ShareLinkCheckService（与生产/审查页同一写回逻辑），分批 100/批串行检测。
 * 产物：.temp/review-unchecked/check-result.json（快照、tally、首轮判失效 id 清单）——阶段 2 输入。
 *
 * ⚠️ 运行器必须 ts-node（tsx 缺 emitDecoratorMetadata，import ORM 模型链必炸），
 * 且必须复制到 app 根目录执行（跨目录引入分裂模型注册宇宙）：
 *   cp ../../../.temp/review-unchecked/1-check.mts ./.tmp-review-check.mts
 *   npx ts-node --transpile-only --compiler-options '{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' ./.tmp-review-check.mts
 *   rm ./.tmp-review-check.mts
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)

const BATCH = 100
const OUT = 'P:/frontAndBehind/.temp/review-unchecked/check-result.json'

async function main() {
  // '@/' 别名运行时注册（照 main.ts；动态引入前必须先注册）
  requireFromApp('module-alias').addAliases({ '@': process.cwd() + '/src' })
  const db = (await import('./src/config/db')).default
  await db.authenticate()
  await db.addModels(Object.values(db.models))
  log(`addModels 完成(${Object.keys(db.models).length} 个模型)`)

  const { shareLinkCheckService } = await import('./src/service/Share/ShareLinkCheckService/index')
  const svc = shareLinkCheckService as any
  const isRunning = () => svc.isRunning()

  // 1. 候选集快照（检测期间新入库/新标死的行不进本轮）
  const checkStart = new Date()
  const [rows] = await db.query(
    `SELECT id FROM share WHERE deletedAt IS NULL AND linkStatus IN (0, 3) ORDER BY linkCheckedAt ASC`
  ) as any[]
  const ids: string[] = rows.map((r: any) => r.id)
  log(`候选集快照：${ids.length} 条（checkStart=${checkStart.toISOString()}）`)

  // 2. 分批检测（锁被占等待让路；批次锁是进程内存变量，仅本进程内互斥）
  let done = 0
  let tally = { valid: 0, invalid: 0, error: 0, skipped: 0 }
  for (let i = 0; i < ids.length; i += BATCH) {
    const batch = ids.slice(i, i + BATCH)
    let start = await svc.startJob({ ids: batch, limit: BATCH })
    if ((start.reused || (!start.jobId && isRunning()))) {
      log(`检测锁被占，等待 60s 重试（批 ${Math.floor(i / BATCH) + 1}）`)
      await new Promise(r => setTimeout(r, 60_000))
      start = await svc.startJob({ ids: batch, limit: BATCH })
    }
    if (!start.jobId) { log(`批 ${Math.floor(i / BATCH) + 1} 无目标，跳过`); continue }

    while (isRunning()) await new Promise(r => setTimeout(r, 3000))
    const s = svc.state ?? {}
    tally = {
      valid: tally.valid + Number(s.valid ?? 0),
      invalid: tally.invalid + Number(s.invalid ?? 0),
      error: tally.error + Number(s.error ?? 0),
      skipped: tally.skipped + Number(s.skipped ?? 0)
    }
    done += batch.length
    log(`进度 ${done}/${ids.length}（本批 valid=${s.valid} invalid=${s.invalid} error=${s.error}；累计 invalid=${tally.invalid}）`)
  }

  // 3. 首轮判定：快照内 id 且 linkCheckedAt > checkStart（本轮真的探过）且判失效
  const [after] = await db.query(
    `SELECT id FROM share
     WHERE id IN (${ids.map(id => `'${id}'`).join(',')})
       AND linkStatus = 2 AND linkCheckedAt > '${checkStart.toISOString().slice(0, 19).replace('T', ' ')}' AND deletedAt IS NULL`
  ) as any[]
  const firstPassInvalid: string[] = after.map((r: any) => r.id)

  writeFileSync(OUT, JSON.stringify({
    checkStart: checkStart.toISOString(),
    finishedAt: new Date().toISOString(),
    snapshotCount: ids.length,
    probed: done,
    firstPassInvalid,
    tally
  }, null, 2))
  log(`完成：快照 ${ids.length} / 已探 ${done}，首轮判失效 ${firstPassInvalid.length} 条，结果已写 ${OUT}`)
  log(`明细 tally=${JSON.stringify(tally)}`)
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
