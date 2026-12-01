/**
 * 组键迁移冲突行合并（任务1前置）
 *
 * 背景：uk_share_item_group_key 唯一索引下，同一作品新旧格式组键各占一行 = 重复条目。
 * 迁移中断 + 新代码上线时间差导致匹配管线建了新行（见 .docs/11-27/条目组键碰撞修复剩余任务.md）。
 *
 * 处理：保留【新格式行】，把【旧行】的 share_item_map 边并入保留行，删除旧行。
 * - 事务执行：(itemId,shareId) 唯一索引冲突会自动回滚
 * - 执行前把两行完整数据 + 全部边导出到 dedup-backup-remote-<时间戳>.json（可回滚）
 * - 幂等：旧行已不存在则跳过
 *
 * 用法：
 *   node .temp/item-group-key-migrate/dedup-conflicts.cjs --dry-run   # 只读演练
 *   node .temp/item-group-key-migrate/dedup-conflicts.cjs --commit    # 正式执行
 */
const { createRequire } = require('module')
const path = require('path')
const fs = require('fs')
const req = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = req('mysql2/promise')

const OUT = __dirname
const COMMIT = process.argv.includes('--commit')
const DRY = process.argv.includes('--dry-run') || !COMMIT

// keep = 新格式行（迁移目标键已占用），drop = 旧格式重复行
const PAIRS = [
  { keep: '389a7456f37e4f2eab0987c69d3fe44a', drop: '1625900dffb441089d095dbf6ac5de85', work: '欢迎来龙餐馆 tmdb:movie:1391021' },
  { keep: '7bec9965bb1f491498b715ed67cd325b', drop: 'ee308c12e2bd4d86bb2c68547493023b', work: '沧元图 youku:tv:366235521' },
]

function readEnv(file) {
  const env = fs.readFileSync(file, 'utf8')
  const g = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]
  return { host: g('DATABASE_HOST'), port: Number(g('DATABASE_PORT')), user: g('USER_NAME'), password: g('DATABASE_PASSWORD'), database: g('DATABASE_NAME') }
}

async function main() {
  const cfg = readEnv(path.join(OUT, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development'))
  console.log(`target=remote host=${cfg.host}:${cfg.port} db=${cfg.database} mode=${DRY ? 'dry-run' : 'commit'}`)
  const c = await mysql.createConnection({ ...cfg, charset: 'utf8mb4' })

  const ids = PAIRS.flatMap((p) => [p.keep, p.drop])
  const ph = ids.map(() => '?').join(',')
  const [rows] = await c.query(`SELECT * FROM share_item WHERE id IN (${ph})`, ids)
  const [edges] = await c.query(`SELECT * FROM share_item_map WHERE itemId IN (${ph})`, ids)
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]))
  const edgeCount = (id) => edges.filter((e) => e.itemId === id).length

  for (const p of PAIRS) {
    const k = byId[p.keep]
    const d = byId[p.drop]
    if (!d) { console.log(`SKIP ${p.work}: drop 行已不存在（幂等）`); continue }
    if (!k) { console.log(`ABORT ${p.work}: keep 行不存在，不允许删行`); await c.end(); process.exit(1) }
    console.log(`PAIR ${p.work}`)
    console.log(`  keep ${p.keep} key=${k.groupKey} edges=${edgeCount(p.keep)}`)
    console.log(`  drop ${p.drop} key=${d.groupKey} edges=${edgeCount(p.drop)}`)
    if (String(d.groupKey).split(':').length >= 5) { console.log('  ABORT: drop 行已是新格式，PAIR 配置错误'); await c.end(); process.exit(1) }
  }

  const movable = PAIRS.filter((p) => byId[p.drop])
  if (DRY) {
    console.log(`dry-run 完成：待合并 ${movable.length} 对；加 --commit 正式执行`)
    await c.end()
    return
  }

  // 备份（含两行完整数据 + 全部边），文件已存在不覆盖
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(OUT, `dedup-backup-remote-${stamp}.json`)
  fs.writeFileSync(backupPath, JSON.stringify({ createdAt: new Date().toISOString(), pairs: PAIRS, items: rows, edges }, null, 2))
  console.log(`备份 -> ${backupPath} (${rows.length} 行 item, ${edges.length} 条边)`)

  await c.beginTransaction()
  try {
    for (const p of movable) {
      const [mv] = await c.query('UPDATE share_item_map SET itemId=?, updatedAt=NOW() WHERE itemId=?', [p.keep, p.drop])
      console.log(`  移动边 ${p.drop} -> ${p.keep}: ${mv.affectedRows} 条`)
      if (mv.affectedRows !== edgeCount(p.drop)) throw new Error(`边数不符：期望 ${edgeCount(p.drop)} 实际 ${mv.affectedRows}`)
      const [del] = await c.query('DELETE FROM share_item WHERE id=?', [p.drop])
      console.log(`  删除重复行 ${p.drop}: ${del.affectedRows}`)
      if (del.affectedRows !== 1) throw new Error('删行数不符')
    }
    await c.commit()
    console.log('COMMIT 成功')
  } catch (e) {
    await c.rollback()
    console.error('ROLLBACK:', e.message)
    process.exit(1)
  }

  const [[{ n }]] = await c.query("SELECT COUNT(*) n FROM share_item WHERE groupKey LIKE 'e:%' AND groupKey REGEXP '^e:[^:]+:[^:]+:[^:]+:[0-9]+$'")
  const [[{ t }]] = await c.query('SELECT COUNT(*) t FROM share_item')
  console.log(`终态：share_item=${t}，e: 新格式=${n}`)
  await c.end()
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
