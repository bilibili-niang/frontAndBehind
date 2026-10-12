/**
 * TG 频道搜索 Provider 集成探针（只读：真实反代搜索 → SearchResult → extractPanLinks，不写库）
 *
 * 运行器必须 ts-node（不能 tsx，provider import 链含 ORM 模型），且复制到 app 根目录执行。
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   cp ../../../.temp/tg-search-provider/integration-probe.ts ./.tmp-tgsearch.ts
 *   npx ts-node --transpile-only --compiler-options '{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' ./.tmp-tgsearch.ts
 *   rm ./.tmp-tgsearch.ts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

async function main() {
  const path = await import('node:path')
  requireFromApp('module-alias').addAliases({ '@': path.join(process.cwd(), 'src') })

  process.env.DATABASE_HOST = '122.51.117.18'
  process.env.DATABASE_PORT = '23303'
  process.env.DATABASE_NAME = 'admin_project'
  process.env.USER_NAME = 'admin_project'
  process.env.DATABASE_PASSWORD = 'admin_project'

  const db = (await import('./src/config/db')).default
  await db.addModels(Object.values(db.models))

  const { TgChannelProvider } = await import('./src/service/PanCrawl/search/tgChannelProvider')
  const { extractPanLinks } = await import('./src/service/PanCrawl/search/panLinkExtractor')
  const provider = new TgChannelProvider({
    channels: ['Netdisk_Movies', 'Aliyun_4K_Movies'],
    timeoutMs: 20000,
    maxMessages: 20
  })

  for (const q of ['哈利波特', '机智的监狱生活', '哥斯拉']) {
    const page = await provider.search(q, 1)
    const links = extractPanLinks(page.results)
    console.log(`\n=== q=${q} ===`)
    console.log(`带链接消息: ${page.results.length} 条; 提取网盘链接: ${links.length} 条`)
    for (const l of links.slice(0, 8)) {
      console.log(`  [${l.source}] ${l.url}${l.extractCode ? ` (码:${l.extractCode})` : ''} ← ${l.searchTitle.slice(0, 40)}`)
    }
  }
  process.exit(0)
}

main().catch((e) => {
  console.error('探针失败:', e)
  process.exit(1)
})
