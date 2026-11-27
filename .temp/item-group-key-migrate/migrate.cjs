/**
 * e: 组键 mediaType 迁移（groupKey e:<source>:<id>:<season> → e:<source>:<kind>:<id>:<season>）
 * - itemId 不变 → share_item_map 边、审查产物、播放历史全部无需改动
 * - 幂等：已是 5 段（新格式）跳过
 * - 备份：--commit 前导出 groupKey CSV 到本目录
 * 用法：
 *   node .temp/item-group-key-migrate/migrate.cjs --target=local --dry-run
 *   node .temp/item-group-key-migrate/migrate.cjs --target=remote --commit
 *   node .temp/item-group-key-migrate/migrate.cjs --target=remote --rollback  # 从备份 CSV 恢复
 */
const { createRequire } = require('module')
const path = require('path')
const fs = require('fs')
const req = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = req('mysql2/promise')

const OUT = __dirname
const TARGET = (process.argv.find((a) => a.startsWith('--target=')) || '--target=local').split('=')[1]
const COMMIT = process.argv.includes('--commit')
const ROLLBACK = process.argv.includes('--rollback')
const BACKUP = path.join(OUT, `groupkey-backup-${TARGET}.csv`)

function readEnv(file) {
  const env = fs.readFileSync(file, 'utf8')
  const g = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]
  return { host: g('DATABASE_HOST'), port: Number(g('DATABASE_PORT')), user: g('USER_NAME'), password: g('DATABASE_PASSWORD'), database: g('DATABASE_NAME') }
}

async function main() {
  const envFile = path.join(OUT, '..', '..', 'backend', 'apps', 'crossPlatformBackend', TARGET === 'remote' ? '.env.development' : '.env')
  const cfg = readEnv(envFile)
  console.log(`target=${TARGET} host=${cfg.host}:${cfg.port} db=${cfg.database}`)

  if (ROLLBACK) {
    if (!fs.existsSync(BACKUP)) throw new Error(`备份不存在: ${BACKUP}`)
    const lines = fs.readFileSync(BACKUP, 'utf8').trim().split('\n').slice(1)
    const c = await mysql.createConnection({ ...cfg, charset: 'utf8mb4' })
    let n = 0
    for (const line of lines) {
      const [id, key] = line.split(',')
      await c.query('UPDATE share_item SET groupKey=? WHERE id=?', [key, id])
      n++
    }
    await c.end()
    console.log(`rollback done: ${n} rows`)
    return
  }

  const c = await mysql.createConnection({ ...cfg, charset: 'utf8mb4' })
  const [rows] = await c.query(`
    SELECT id, groupKey, kind, externalId, seasonNumber
    FROM share_item WHERE groupKey LIKE 'e:%' ORDER BY groupKey`)
  console.log(`e: 键条目总数: ${rows.length}`)

  const plan = []
  const conflicts = []
  const existing = new Set(rows.map((r) => r.groupKey))
  for (const r of rows) {
    const parts = String(r.groupKey).split(':')
    // 新格式 e:<source>:<kind>:<id>:<season>（5 段）跳过；含更多段的外部 ID 也按新格式识别
    const isNew = parts.length >= 5 && /^[a-z]+$/.test(parts[2]) && /^\d+$/.test(parts[parts.length - 1])
    if (isNew) continue
    if (parts.length !== 4) { conflicts.push({ id: r.id, key: r.groupKey, reason: '段数异常' }); continue }
    const newKey = `e:${parts[1]}:${String(r.kind || 'other')}:${parts[2]}:${parts[3]}`
    if (existing.has(newKey)) { conflicts.push({ id: r.id, key: r.groupKey, reason: `新键已存在: ${newKey}` }); continue }
    plan.push({ id: r.id, oldKey: r.groupKey, newKey, kind: r.kind })
  }
  console.log(`待迁移: ${plan.length}, 跳过(已新格式): ${rows.length - plan.length - conflicts.length}, 冲突: ${conflicts.length}`)
  if (conflicts.length) console.log('冲突样例:', JSON.stringify(conflicts.slice(0, 10), null, 2))

  // 按新键分组，验证迁移后同 id 跨 kind 的 workKey 不再重复
  const byId = new Map()
  for (const p of plan) {
    const m = p.newKey.match(/^e:([^:]+):([^:]+):([^:]+):(\d+)$/)
    if (!m) continue
    const wk = `e:${m[1]}:${m[2]}:${m[3]}`
    byId.set(wk, (byId.get(wk) || 0) + 1)
  }
  console.log(`迁移后 workKey 数: ${byId.size}`)

  if (!COMMIT) {
    fs.writeFileSync(path.join(OUT, `migrate-plan-${TARGET}.json`), JSON.stringify({ plan, conflicts, byIdSize: byId.size }, null, 2))
    console.log('dry-run 完成，计划写入 migrate-plan-*.json；加 --commit 正式执行')
    await c.end()
    return
  }

  if (!fs.existsSync(BACKUP)) {
    const csv = ['id,groupKey', ...rows.map((r) => `${r.id},${r.groupKey}`)].join('\n')
    fs.writeFileSync(BACKUP, csv)
    console.log(`备份 -> ${BACKUP} (${rows.length} 行)`)
  }
  let done = 0
  for (const p of plan) {
    try {
      await c.query('UPDATE share_item SET groupKey=?, updatedAt=NOW() WHERE id=?', [p.newKey, p.id])
      done++
      if (done % 500 === 0) console.log(`migrated ${done}/${plan.length}`)
    } catch (e) { console.log(`FAIL ${p.id} ${p.oldKey}: ${e.message}`) }
  }
  const [after] = await c.query(`SELECT COUNT(*) c FROM share_item WHERE groupKey LIKE 'e:%' AND groupKey REGEXP '^e:[^:]+:[^:]+:[^:]+:[0-9]+$'`)
  console.log(`完成: ${done}/${plan.length}; 新格式行数: ${after[0].c}`)
  await c.end()
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
