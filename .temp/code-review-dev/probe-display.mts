/**
 * works 驱动展示聚合探针：listWorks / workVersions 新口径自测
 * 用法：cd backend/apps/crossPlatformBackend
 *       pnpm exec cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/code-review-dev/probe-display.mts [tmdbId=1396]
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { shareService } from '@/service/Share/ShareService'
import db from '@/config/db'

const APP_DIR = resolve(new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '../../backend/apps/crossPlatformBackend')
void readFileSync(resolve(APP_DIR, '.env')) // 仅提示 env 来源（实际 env 由 dotenv -e 注入）

const tmdbId = process.argv[2] || '1396'

const works = await shareService.listWorks({ current: 1, size: 10 })
console.log(`== listWorks == total=${works.total} 本页=${works.records.length}`)
for (const card of works.records.slice(0, 6)) {
  console.log(`- ${card.title} | v${card.versionCount} | tmdbId=${card.tmdbId} | rating=${card.rating} | coveredSeasons=${JSON.stringify(card.coveredSeasons)}`)
}
const multiSeason = works.records.filter((c: any) => c.coveredSeasons?.length >= 2)
console.log(`本页多季聚合卡：${multiSeason.length} 张`)

const versions = await shareService.workVersions(String(tmdbId))
console.log(`== workVersions(${tmdbId}) == 头部：${versions.tmdbTitle} (${versions.year}) rating=${(versions as any).rating}`)
console.log(`版本数=${versions.versions.length}`)
for (const v of versions.versions.slice(0, 8)) {
  console.log(`- ${String(v.title).slice(0, 26)} | ${v.platform} | link=${v.linkStatus} | coveredSeasons=${JSON.stringify((v as any).coveredSeasons)}`)
}
const flat = versions.versions.filter((v: any) => v.coveredSeasons.length === 0)
console.log(`整部/电影版本：${flat.length}，带季版本：${versions.versions.length - flat.length}`)
await (db as any).sequelize?.close?.().catch?.(() => {})
process.exit(0)
