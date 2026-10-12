/**
 * AI 审查马拉松（code 引擎，2026-10-13 夜间，用户指令「还有ai识别，你来一个个识别」）
 * code 引擎纯规则零 LLM 成本：分类识别/匹配校验/黑名单违法审查/作品清单识别 + TMDB 富化（CF 反代可达）。
 * 到 deadline 停止开新批；跑完的行 aiReviewStatus 写回，后续由本会话对 uncertain/suspicious 行人工精审。
 */
import { createRequire } from 'module'
import path from 'path'

const appDir = path.resolve(__dirname)
const req = createRequire(path.join(appDir, 'package.json'))
req('dotenv').config({ path: path.join(appDir, '.env.development') })
req('module-alias').addAliases({ '@': path.join(appDir, 'src') })
process.chdir(appDir)

async function main() {
  const { default: db } = await import('@/config/db')
  await db.addModels(Object.values(db.models))
  const { aiReviewService } = await import('@/service/Share/AiReviewService/index')
  await db.authenticate()

  const args = process.argv.slice(2)
  const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
  const BATCH = Math.max(10, Number(argOf('--batch') ?? 300))
  const CONCURRENCY = Math.max(1, Number(argOf('--concurrency') ?? 4))
  const DEADLINE = argOf('--deadline') ? new Date(String(argOf('--deadline'))).getTime() : 0
  const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

  console.log(`[${ts()}] 审查马拉松启动 batch=${BATCH} concurrency=${CONCURRENCY} deadline=${DEADLINE ? new Date(DEADLINE).toLocaleString('zh-CN') : '无'}`)

  let rounds = 0
  let totalDone = 0
  while (true) {
    if (DEADLINE && Date.now() >= DEADLINE - 60_000) {
      console.log(`[${ts()}] 到达 deadline，收工（共 ${rounds} 轮 ${totalDone} 条）`)
      break
    }
    try {
      const summary = await aiReviewService.runBatch({ engine: 'code', limit: BATCH, apply: true, concurrency: CONCURRENCY })
      rounds++
      const done = Object.values(summary.stats).reduce((a: number, b: any) => a + Number(b || 0), 0)
      totalDone += done
      console.log(`[${ts()}] 轮次 #${rounds}：${JSON.stringify(summary.stats)}（累计 ${totalDone}）`)
      if (summary.total === 0) {
        console.log(`[${ts()}] 待审清零，收工`)
        break
      }
      await sleep(3000)
    } catch (err: any) {
      console.log(`[${ts()}] ⚠ 本轮异常（${err?.message || err}），60s 后重试`)
      await sleep(60_000)
    }
  }
  await (db as any).close?.().catch?.(() => {})
  process.exit(0)
}

main().catch(e => { console.error('fatal:', e?.message || e); process.exit(1) })
