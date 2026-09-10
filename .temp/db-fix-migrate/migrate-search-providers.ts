/**
 * 一次性迁移脚本：cron_config → pan_crawl_search_provider
 *
 * 从 cron_config 表读取 JSON blob，逐条写入新表。
 * 幂等：已存在的 id 跳过，不会重复插入。
 * 同时补充运行时添加的 Provider（SerpAPI、Uapi）。
 *
 * 运行方式：
 *   cross-env NODE_ENV=development dotenv -e .env.development ts-node ./scripts/migrate-search-providers.ts
 */

import dotenv from 'dotenv'
import path from 'path'
import fs from 'fs'


const NODE_ENV = process.env.NODE_ENV || 'development'
const envPath = path.resolve(process.cwd(), `.env.${NODE_ENV}`)
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath })
} else {
  dotenv.config()
}

import sequelize from '../../backend/apps/crossPlatformBackend/src/config/db'
import PanCrawlSearchProvider from '../../backend/apps/crossPlatformBackend/src/schema/panCrawl/PanCrawlSearchProvider'
import CronConfig from '../../backend/apps/crossPlatformBackend/src/schema/cron/CronConfig'

/** 运行时通过 API 添加的 Provider（不在 cron_config 的 built-in 列表中） */
const RUNTIME_PROVIDERS = [
  {
    id: 'serpapi_1787918240517',
    name: 'SerpAPI(Google)',
    type: 'serpapi',
    config: { num: 10, timeoutMs: 15000 },
    isEnabled: true,
    isDefault: false,
    isBuiltIn: false,
    priority: 1
  },
  {
    id: 'uapi_1787920303542',
    name: 'Uapi搜索聚合',
    type: 'uapi',
    config: { apiKey: 'uapi-cwyiojdkBusvFJH7kXccM61XhoygBg7u55jPA2QN', limit: 10, timeoutMs: 20000 },
    isEnabled: true,
    isDefault: true,
    isBuiltIn: false,
    priority: 1
  }
]

async function migrate() {
  console.log(`[migrate-search-providers] NODE_ENV=${NODE_ENV}`)

  await sequelize.authenticate()
  await sequelize.sync({ alter: true })
  console.log('[migrate-search-providers] 数据库连接成功，表结构已同步')

  // 读取旧数据
  const providersRow = await CronConfig.findOne({ where: { configKey: 'pan_crawl_search_providers' } as any })
  let providers: any[] = []
  if (providersRow && (providersRow as any).configValue) {
    try {
      providers = JSON.parse((providersRow as any).configValue)
    } catch (e) {
      console.error('[migrate-search-providers] JSON 解析失败:', e)
    }
  }

  // 读取默认 Provider ID
  const defaultRow = await CronConfig.findOne({ where: { configKey: 'pan_crawl_default_provider' } as any })
  let defaultId: string | null = null
  if (defaultRow && (defaultRow as any).configValue) {
    try {
      defaultId = JSON.parse((defaultRow as any).configValue)
    } catch {
      defaultId = (defaultRow as any).configValue
    }
  }
  console.log(`[migrate-search-providers] 旧 cron_config: ${providers.length} 条, 默认=${defaultId}`)

  // 合并：cron_config 中的 + 运行时添加的
  const allProviders = [...providers]
  for (const rp of RUNTIME_PROVIDERS) {
    if (!allProviders.some(p => p.id === rp.id)) {
      allProviders.push(rp)
    }
  }

  // 如果 Uapi 是运行时设为默认的，覆盖 defaultId
  const uapiExists = RUNTIME_PROVIDERS.find(p => p.isDefault)
  if (uapiExists) defaultId = uapiExists.id

  // 逐条迁移
  let created = 0
  let skipped = 0
  for (const p of allProviders) {
    const existing = await PanCrawlSearchProvider.findByPk(p.id)
    if (existing) {
      skipped++
      continue
    }

    await PanCrawlSearchProvider.create({
      id: p.id,
      name: p.name,
      type: p.type,
      config: p.config || {},
      isEnabled: p.isEnabled ?? true,
      isDefault: p.id === defaultId,
      isBuiltIn: p.isBuiltIn ?? false,
      priority: p.priority ?? 99
    } as any)
    created++
    console.log(`  [创建] ${p.id} (${p.name})`)
  }

  // 确保默认标记正确
  if (defaultId) {
    await PanCrawlSearchProvider.update({ isDefault: false } as any, { where: {} as any })
    await PanCrawlSearchProvider.update({ isDefault: true } as any, { where: { id: defaultId } as any })
    console.log(`[migrate-search-providers] 默认 Provider 设为: ${defaultId}`)
  }

  console.log(`[migrate-search-providers] 完成：创建 ${created} 条，跳过 ${skipped} 条`)

  const count = await PanCrawlSearchProvider.count()
  console.log(`[migrate-search-providers] 新表现有 ${count} 条记录`)
}

migrate()
  .then(() => {
    console.log('[migrate-search-providers] 迁移成功')
    process.exit(0)
  })
  .catch(e => {
    console.error('[migrate-search-providers] 迁移失败:', e)
    process.exit(1)
  })
