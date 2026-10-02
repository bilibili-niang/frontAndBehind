/**
 * 产物完整性审计：扫描 identified/ 全部文件，校验
 *   1. JSON 合法  2. results 非空  3. 每条 shareId 为 32 位十六进制且有 review
 *   4. 与批次源文件对账：shareId 全覆盖（不多不少不重复）
 * 输出问题清单 invalid-list.json 供修复流程消费
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const identifiedDir = path.resolve(__dirname, 'identified')

const problems: Array<{ file: string; issue: string; detail?: string }> = []
const okFiles: string[] = []

for (const f of fs.readdirSync(identifiedDir).filter(f => f.endsWith('.review.json'))) {
  const batchId = f.replace(/\.review\.json$/, '')
  const file = path.resolve(identifiedDir, f)
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf-8'))
    const rs: any[] = j.results
    if (!Array.isArray(rs) || rs.length === 0) { problems.push({ file: f, issue: 'results 为空或缺失' }); continue }
    const badId = rs.find((r: any) => typeof r?.shareId !== 'string' || !/^[0-9a-f]{32}$/.test(r.shareId))
    if (badId) { problems.push({ file: f, issue: '存在非法 shareId', detail: JSON.stringify(badId).slice(0, 160) }); continue }
    const noReview = rs.find((r: any) => !r.review || typeof r.review !== 'object')
    if (noReview) { problems.push({ file: f, issue: '存在缺 review 的条目', detail: noReview.shareId }); continue }

    // 与源文件对账
    let src: any = null
    for (const dir of ['batches', 'notree']) {
      const p = path.resolve(__dirname, dir, `${batchId}.json`)
      if (fs.existsSync(p)) { src = JSON.parse(fs.readFileSync(p, 'utf-8')); break }
    }
    if (!src) { problems.push({ file: f, issue: '找不到批次源文件' }); continue }
    const inputIds: string[] = (src.resources || []).map((r: any) => r.id)
    const resultIds = rs.map((r: any) => r.shareId)
    const dup = resultIds.find((id: string, i: number) => resultIds.indexOf(id) !== i)
    const missing = inputIds.filter((id: string) => !resultIds.includes(id))
    const extra = resultIds.filter((id: string) => !inputIds.includes(id))
    if (dup) problems.push({ file: f, issue: 'shareId 重复', detail: dup })
    if (missing.length) problems.push({ file: f, issue: `漏识别 ${missing.length} 条`, detail: missing.slice(0, 5).join(',') })
    if (extra.length) problems.push({ file: f, issue: `多余 ${extra.length} 条`, detail: extra.slice(0, 5).join(',') })
    if (!dup && !missing.length && !extra.length) okFiles.push(f)
  } catch (e: any) {
    problems.push({ file: f, issue: 'JSON 解析失败', detail: String(e?.message || e).slice(0, 120) })
  }
}

console.log(`审计完成：合格 ${okFiles.length} 个，问题 ${problems.length} 个`)
for (const p of problems) console.log(`  ✗ ${p.file}: ${p.issue}${p.detail ? ' — ' + p.detail : ''}`)
fs.writeFileSync(path.resolve(__dirname, 'invalid-list.json'), JSON.stringify(problems, null, 1), 'utf-8')
