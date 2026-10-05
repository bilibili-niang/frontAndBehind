/** 诊断：真实 quarkProbe → 提取 fid 样本（2026-10-05） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { quarkProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/quarkProber')
  const { PROBE_BUDGET_MS } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/shared')
  void PROBE_BUDGET_MS
  const result = await quarkProbe('https://pan.quark.cn/s/aba0915d6e5e', { fetchTree: true, budgetMs: 60000, intervalMs: 300, maxDepth: 4, maxEntries: 500 })
  console.log('probe 状态:', result.linkStatus, '| reason:', (result.reason || '').slice(0, 80))
  const walk = (node: any, depth = 0): void => {
    if (node.fid) console.log('  '.repeat(depth) + `[fid=${node.fid}] ${node.name} (${node.type}${node.size ? ', ' + node.size + 'B' : ''})`)
    for (const c of node.children ?? []) walk(c, depth + 1)
  }
  if (result.tree) walk(result.tree)
  else console.log('无树:', JSON.stringify(result).slice(0, 200))
  process.exit(0)
}

void main()
