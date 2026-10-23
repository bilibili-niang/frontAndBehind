/**
 * 4-decide-batch.mjs
 *
 * 把"我审查后的 decisions JSON"翻译成可执行的 SQL UPDATE 列表，
 * 不连库——纯本地转换。输出 apply-input.json 给 5-apply-batch.mjs 消费。
 *
 * decisions-batch-0.json 形状：
 *   {
 *     "ts": "...",
 *     "batch": { "offset": 0, "size": 12 },
 *     "decisions": [
 *       {
 *         "id": "...",
 *         "aiReviewStatus": "passed" | "offline_illegal" | "unbound" | "suspicious" | "failed" | "content_blocked",
 *         "aiReviewResult": { kind, match, matchEvidence, suggestedTitle, legal, legalConfidence, legalCategory, legalEvidence, works, engine: "manual" },
 *         "applyOfflineIllegal": true | false,    // 仅 aiReviewStatus === 'offline_illegal' 时才考虑
 *         "reason": "..."
 *       }
 *     ]
 *   }
 *
 * 用法（仓库根）：
 *   cd backend && node ../.temp/ai-manual-review/4-decide-batch.mjs <offset>
 *   例：node ../.temp/ai-manual-review/4-decide-batch.mjs 0
 *
 * 输出：
 *   apply-input-{offset}.json — 5-apply-batch.mjs 直接读这个
 *
 * 不连库；只做 JSON 校验与翻译。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const offset = Number(process.argv[2] ?? 0)
if (!Number.isFinite(offset) || offset < 0) {
  console.error('用法: node 4-decide-batch.mjs <offset>')
  process.exit(2)
}

const decPath = path.join(HERE, `decisions-batch-${String(offset).padStart(3, '0')}.json`)
const outPath = path.join(HERE, `apply-input-${String(offset).padStart(3, '0')}.json`)

const decisionsDoc = JSON.parse(readFileSync(decPath, 'utf8'))
const decisions = decisionsDoc.decisions ?? []

// 枚举合法性
const STATUS_SET = new Set(['passed', 'offline_illegal', 'unbound', 'suspicious', 'failed', 'content_blocked'])
const out = []
for (const d of decisions) {
  if (!d.id || typeof d.id !== 'string') throw new Error(`缺 id 或 id 类型错: ${JSON.stringify(d)}`)
  if (!STATUS_SET.has(d.aiReviewStatus)) throw new Error(`id=${d.id} aiReviewStatus 非法: ${d.aiReviewStatus}`)
  if (d.aiReviewResult === undefined || d.aiReviewResult === null) throw new Error(`id=${d.id} 缺 aiReviewResult`)
  if (typeof d.aiReviewResult !== 'object') throw new Error(`id=${d.id} aiReviewResult 非对象`)

  // aiReviewResult 落库时加上 engine 与人工标记字段，便于审计
  const enriched = {
    ...d.aiReviewResult,
    engine: 'manual-ai', // 标记是手动 AI 审查（非项目 aiReview 引擎产物）
    manualReason: d.reason ?? null,
    manualAppliedOffline: d.applyOfflineIllegal === true,
  }

  out.push({
    id: d.id,
    aiReviewStatus: d.aiReviewStatus,
    aiReviewResult: enriched,
    setDown: d.aiReviewStatus === 'offline_illegal' && d.applyOfflineIllegal === true,
    dryRun: d.dryRun === true, // 透传 dryRun 标记（5-apply-batch 不实际 UPDATE）
  })
}

writeFileSync(outPath, JSON.stringify({ ts: new Date().toISOString(), source: path.basename(decPath), count: out.length, updates: out }, null, 2), 'utf8')

let report = `==> 翻译完成：${decisions.length} 条 decisions → apply-input-${String(offset).padStart(3, '0')}.json\n`
report += '==> 将被实际 UPDATE（不带 dryRun=true 的）'
const realUpdates = out.filter((u) => !u.dryRun)
report += `: ${realUpdates.length} 条\n`
const byStatus = {}
for (const u of realUpdates) {
  const k = u.aiReviewStatus + (u.setDown ? '(apply=status=1)' : '')
  byStatus[k] = (byStatus[k] ?? 0) + 1
}
for (const [k, v] of Object.entries(byStatus)) report += `  - ${k}: ${v}\n`
const dryRun = out.filter((u) => u.dryRun).length
if (dryRun) report += `  - dryRun 跳过实际写入: ${dryRun} 条\n`
report += `==> 输出: ${outPath}\n`
console.log(report)