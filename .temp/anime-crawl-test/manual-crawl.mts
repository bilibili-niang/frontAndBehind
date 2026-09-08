/**
 * 手动爬取测试（关键词从命令行参数传入，中文安全：不走 Git Bash curl）
 * 用法：npx tsx manual-crawl.mts <逗号分隔关键词> [pageLimit]
 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const BASE = 'http://localhost:30033/api'
const argKeywords = process.argv[2]
const pageLimit = Number(process.argv[3] || 1)

if (!argKeywords) {
  console.error('缺少关键词参数，例：npx tsx manual-crawl.mts "从零开始的异世界生活"')
  process.exit(1)
}
const keywords = argKeywords.split(',').map(s => s.trim()).filter(Boolean)

async function main() {
  const createRes = await fetch(`${BASE}/pan-crawl/task`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'manual', keywords, pageLimit, remark: '手动触发爬取' })
  })
  const createJson = await createRes.json()
  console.log('=== 创建任务 ===')
  console.log('HTTP', createRes.status, 'success:', createJson?.success, '| msg:', createJson?.msg)
  if (!createJson?.success) {
    console.log(JSON.stringify(createJson, null, 2))
    return
  }
  const taskId = createJson.data?.id
  console.log('taskId =', taskId, '| keywords =', JSON.stringify(keywords))

  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const progJson = await (await fetch(`${BASE}/pan-crawl/task/${taskId}/progress`)).json()
    const p = progJson?.data || {}
    console.log(`[${new Date().toLocaleTimeString()}] status=${p.status} keywords=${p.processedKeywords ?? '?'}/${p.totalKeywords ?? '?'} extracted=${p.extractedCount ?? '?'} imported=${p.importedCount ?? '?'} duplicate=${p.duplicateCount ?? '?'}`)
    if (['success', 'failed', 'canceled'].includes(p.status)) {
      console.log('=== 最终 ===')
      console.log(JSON.stringify(p, null, 2))
      break
    }
  }
}

main().catch(e => { console.error('脚本异常:', e); process.exit(1) })
