// 单测 matchTitle：钢铁森林 tree + realTitle
import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
require('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const { matchTitle } = await import('@/service/PanCrawl/search/titleMatcher.ts')
const r = await matchTitle({
  tree: { name: '钢铁森林', type: 'dir', children: [{ name: '钢铁森林', type: 'dir' }] },
  realTitle: '钢铁森林',
  fallbackTitle: '森中有林',
})
console.log(JSON.stringify(r, null, 1))
process.exit(0)
