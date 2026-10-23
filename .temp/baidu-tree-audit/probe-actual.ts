/**
 * 用项目真实 baiduProbe 跑活链——验证其当前实际行为（是否 Z_DATA_ERROR → ERROR 无树）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/baidu-tree-audit/probe-actual.ts <url> <code>
 */
import 'reflect-metadata'
import { baiduProbe } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber'

async function main() {
  const [url, code] = process.argv.slice(2)
  const r = await baiduProbe(url!, {
    extractCode: code || '',
    fetchTree: true,
    budgetMs: 30000,
    maxDepth: 100,
    maxEntries: 2000,
    pageSize: 50,
    requestIntervalMs: 300,
  })
  console.log('linkStatus =', r.linkStatus)
  console.log('reason     =', r.reason)
  console.log('title      =', r.title)
  console.log('fileCount  =', r.fileCount)
  console.log('truncated  =', r.truncated)
  console.log('tree根节点  =', r.tree ? `${r.tree.name} (${r.tree.children?.length ?? 0} children)` : 'null')
}

main().catch(e => {
  console.log('!! baiduProbe 抛出异常（probeShare 会 catch 归 ERROR）:')
  console.log('   ', e?.message || e)
  console.log('   ', e?.cause || '')
  process.exit(0)
})
