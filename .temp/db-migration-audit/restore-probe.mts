/**
 * 一次性修复：还原第一次 e2e 因探针选择不当产生的 item/边变更。
 * - 删除 e2e 新建的镜像边 610e3abb + 新条目 d9940cba
 * - 在探针上重建指向原条目 58f61057 的 evidence=null 镜像边（业务等价；原边 id 未记录，用新 uuid）
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/db-migration-audit/restore-probe.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })
const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any
const exec = async (sql: string, repl?: any[]) => seq.query(sql, { replacements: repl })
const q = async (sql: string, repl?: any[]) => (await seq.query(sql, { replacements: repl }))[0] as any[]

const PROBE = '14466e0a17f9431ab48f537d20b625cb'
const OLD_ITEM = '58f6105747494b83ade810f89d1cb20a'
const NEW_ITEM = 'd9940cba5f794faf833a481e0638d588'
const NEW_EDGE = '610e3abb8fb44fc2b0ec4cae9ea37af0'
const newId = randomUUID().replace(/-/g, '')

// 1. 删 e2e 新建的边 + 条目（条目仅有这一条边，确认无其他引用）
const oldItemEdges = await q(`SELECT COUNT(*) AS c FROM share_item_map WHERE itemId = BINARY ?`, [NEW_ITEM])
if (Number(oldItemEdges[0].c) !== 1) throw new Error('新条目边数 != 1，终止以免误删')
await exec(`DELETE FROM share_item_map WHERE id = BINARY ?`, [NEW_EDGE])
await exec(`DELETE FROM share_item WHERE id = BINARY ?`, [NEW_ITEM])
process.stdout.write(`已删新建边 ${NEW_EDGE} 与条目 ${NEW_ITEM}\n`)

// 2. 重建原镜像边（evidence=null, status=0）
await exec(
  `INSERT INTO share_item_map (id, itemId, shareId, evidence, contentConfidence, status, createdAt, updatedAt)
   VALUES (?, ?, ?, NULL, NULL, 0, NOW(), NOW())`,
  [newId, OLD_ITEM, PROBE]
)
process.stdout.write(`已重建镜像边 ${newId}: ${OLD_ITEM} → ${PROBE}\n`)

const check = await q(`SELECT id, itemId, shareId, evidence FROM share_item_map WHERE shareId = BINARY ? AND itemId = BINARY ?`, [PROBE, OLD_ITEM])
process.stdout.write(`校验：探针上指向原条目的镜像边 ${check.length} 条\n`)
await seq.close()
process.exit(0)
