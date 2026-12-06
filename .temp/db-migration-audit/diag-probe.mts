/**
 * 只读诊断：e2e 跑完后探针行的边/条目真实状态，确认是否有残留。
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/db-migration-audit/diag-probe.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })
const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any
const q = async (sql: string, repl?: any[]) => (await seq.query(sql, { replacements: repl }))[0] as any[]

const PROBE = '14466e0a17f9431ab48f537d20b625cb'
const OLD_ITEM = '58f6105747494b83ade810f89d1cb20a'
const NEW_ITEM = 'd9940cba5f794faf833a481e0638d588'

const out = {
  probeShare: await q(`SELECT id, title, manualMatch, metaMatchStatus, LEFT(tmdbMeta,300) AS meta FROM share WHERE id = BINARY ?`, [PROBE]),
  edgesOnProbe: await q(`SELECT id, itemId, evidence, status, createdAt, updatedAt FROM share_item_map WHERE shareId = BINARY ?`, [PROBE]),
  oldItem: await q(`SELECT id, groupKey, title, externalSource, externalId, kind FROM share_item WHERE id = BINARY ?`, [OLD_ITEM]),
  newItem: await q(`SELECT id, groupKey, title, externalSource, externalId, kind, createdAt FROM share_item WHERE id = BINARY ?`, [NEW_ITEM]),
  oldItemEdges: await q(`SELECT id, shareId FROM share_item_map WHERE itemId = BINARY ?`, [OLD_ITEM]),
  newItemEdges: await q(`SELECT id, shareId FROM share_item_map WHERE itemId = BINARY ?`, [NEW_ITEM]),
  leftoverLogs: await q(`SELECT COUNT(*) AS c FROM app_log WHERE message LIKE '%e2e-rematch%'`),
  leftoverMsgs: await q(`SELECT COUNT(*) AS c FROM userMessage WHERE userId LIKE 'e2e-rematch%'`)
}
process.stdout.write(JSON.stringify(out, null, 2) + '\n')
await seq.close()
process.exit(0)
