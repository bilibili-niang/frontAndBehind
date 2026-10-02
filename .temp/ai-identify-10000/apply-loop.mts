/**
 * 落库守护循环：扫描 identified/ 中尚无 receipts 回执的产物，逐个落库，60s 轮询
 * 单实例互斥由外部保证（只起一个进程）；识别 agent 产出后自动入库，无需人工盯
 * 用法：../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/apply-loop.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const identifiedDir = path.resolve(__dirname, 'identified')
const receiptsDir = path.resolve(__dirname, 'receipts')
const APP_DIR = path.resolve(__dirname, '../../backend/apps/crossPlatformBackend')
const TSX = path.resolve(APP_DIR, '../../node_modules/.bin/tsx')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 产物结构校验：合法 JSON + 每条 shareId 为 32 位十六进制（拦住 agent 半成品/损坏产物） */
function validate(filePath: string): boolean {
  try {
    const j = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    const rs = j.results
    if (!Array.isArray(rs) || rs.length === 0) return false
    return rs.every((r: any) => typeof r?.shareId === 'string' && /^[0-9a-f]{32}$/.test(r.shareId) && r.review)
  } catch {
    return false
  }
}

for (;;) {
  const pending = fs.readdirSync(identifiedDir)
    .filter(f => f.endsWith('.review.json'))
    .filter(f => !fs.existsSync(path.resolve(receiptsDir, f.replace(/\.review\.json$/, '.done.json'))))
    // 5 分钟冷却：产物落盘 5 分钟内不消费（agent 可能还在追加/修订），防吃半成品
    .filter(f => Date.now() - fs.statSync(path.resolve(identifiedDir, f)).mtimeMs > 5 * 60_000)
    .filter(f => {
      const ok = validate(path.resolve(identifiedDir, f))
      if (!ok) console.log(`[apply-loop] ${f} 结构校验不通过，跳过待人工检查`)
      return ok
    })
  if (pending.length > 0) {
    console.log(`[apply-loop] ${new Date().toLocaleTimeString()} 待落库 ${pending.length}：${pending.join(', ')}`)
    for (const f of pending) {
      try {
        execFileSync(TSX, ['../../../.temp/ai-identify-10000/apply-review.mts', '--file', `identified/${f}`], {
          cwd: APP_DIR, stdio: 'inherit', shell: process.platform === 'win32'
        })
      } catch (e: any) {
        console.error(`[apply-loop] ${f} 落库进程失败：${String(e?.message || e).slice(0, 200)}（下轮重试）`)
        break
      }
    }
  }
  await sleep(60_000)
}
