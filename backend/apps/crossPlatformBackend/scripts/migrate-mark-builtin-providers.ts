/**
 * 一次性迁移：给 pan_crawl_search_providers 中已知内置 type 的 provider 加 isBuiltIn=true 标记
 *
 * 默认内置：duckduckgo
 * 默认非内置：serpapi, bocha（用户自加）
 *
 * 用法：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=production npx dotenv -e .env.production -- tsx ./scripts/migrate-mark-builtin-providers.ts [--dry-run]
 */
import { addAliases } from 'module-alias'
import path from 'path'
addAliases({ '@': path.join(__dirname, '../src') })

import CronConfigRepository from '@/repository/CronConfigRepository'
import { BUILT_IN_BY_TYPE } from '@/service/PanCrawl/search/builtInProviders'

const CONFIG_KEY = 'pan_crawl_search_providers'

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const repo = new CronConfigRepository()
  const providers: any[] = await repo.getJson(CONFIG_KEY, [] as any[])

  console.log(`目标库配置共 ${providers.length} 条`)
  console.log(`dry-run: ${dryRun ? 'YES' : 'no'}`)

  let dirty = 0
  for (const p of providers) {
    const expectedBuiltIn = BUILT_IN_BY_TYPE.has(p.type)
    if (p.isBuiltIn !== expectedBuiltIn) {
      p.isBuiltIn = expectedBuiltIn
      dirty++
      console.log(`  - ${p.id} (${p.type}) → isBuiltIn=${expectedBuiltIn}`)
    } else {
      console.log(`  ✓ ${p.id} (${p.type}) isBuiltIn=${p.isBuiltIn} (no change)`)
    }
  }

  if (dirty === 0) {
    console.log('\n所有记录已对齐，无需写库')
    return
  }

  if (dryRun) {
    console.log(`\n[dry-run] ${dirty} 条将更新，未实际写库`)
    return
  }

  await repo.setJson(CONFIG_KEY, providers, '网盘爬取搜索接口配置')
  console.log(`\n✓ 已写入 ${dirty} 条标记更新`)
}

main().catch(e => { console.error(e.message); process.exit(1) })