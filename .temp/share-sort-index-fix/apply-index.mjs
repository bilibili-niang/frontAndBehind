/**
 * 分享列表 Out of sort memory 复发——索引治本（方案 B）+ sort buffer 持久化兜底
 *
 * 默认连本地库、默认 dry-run（只诊断 + EXPLAIN 对照，不写任何东西）。
 * 加 --apply 才建索引；加 --persist-sort-buffer <bytes> 才 SET PERSIST（两者需同时给）。
 *
 * 本地：  node ../../../.temp/share-sort-index-fix/apply-index.mjs --apply
 * 线上：  node ../../../.temp/share-sort-index-fix/apply-index.mjs \
 *           --host 122.51.117.18 --port 23303 --user root --password '***' --database admin_project \
 *           --apply --persist-sort-buffer 4194304
 */
import { createRequire } from 'node:module'
import process from 'node:process'

const req = createRequire(new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url))
req('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })
const mysql = req('mysql2/promise')

const argv = process.argv.slice(2)
const opt = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? undefined : argv[i + 1]
}
const TARGET = {
  host: opt('host') || process.env.DATABASE_HOST,
  port: Number(opt('port') || process.env.DATABASE_PORT || 3306),
  user: opt('user') || process.env.USER_NAME,
  password: opt('password') || process.env.DATABASE_PASSWORD,
  database: opt('database') || process.env.DATABASE_NAME,
}
const APPLY = argv.includes('--apply')
const PERSIST = opt('persist-sort-buffer') != null ? Number(opt('persist-sort-buffer')) : undefined

/** 真实 ORDER BY 口径：ShareService.list 的 [[sortField,'DESC'],['id','ASC']] + ShareRepository 公开口径 */
const PUB = `deletedAt IS NULL AND sourceType='crawl' AND status=0
  AND JSON_EXTRACT(\`fileTree\`,'$.tree') IS NOT NULL AND JSON_EXTRACT(\`fileTree\`,'$.tree') <> CAST('null' AS JSON)`
const ADMIN = `deletedAt IS NULL AND sourceType='crawl'`

const INDEXES = [
  { name: 'idx_share_sourceType_viewCount_id', cols: '`sourceType` ASC, `viewCount` DESC, `id` ASC' },
  { name: 'idx_share_sourceType_createdAt_id', cols: '`sourceType` ASC, `createdAt` DESC, `id` ASC' },
  { name: 'idx_share_sourceType_updatedAt_id', cols: '`sourceType` ASC, `updatedAt` DESC, `id` ASC' },
]

const CASES = [
  { label: 'C端 最热（list?sort=viewCount）', where: PUB, order: 'viewCount DESC, id ASC' },
  { label: 'C端 最新（list?sort=createdAt）', where: PUB, order: 'createdAt DESC, id ASC' },
  { label: 'C端 最近更新（list?sort=updatedAt）', where: PUB, order: 'updatedAt DESC, id ASC' },
  { label: 'C端 评分最高（list?sort=rating，表达式排序无索引可救）', where: PUB, order: `JSON_EXTRACT(\`tmdbMeta\`,'$.rating') DESC, id ASC` },
  { label: 'works 聚合（findWorkShareRows）', where: PUB, order: 'viewCount DESC, id ASC' },
  { label: '管理端 列表（不传 status）', where: ADMIN, order: 'createdAt DESC, id ASC' },
]

const conn = await mysql.createConnection({ ...TARGET, multipleStatements: false })
const realSql = (c) => `SELECT * FROM share WHERE ${c.where} ORDER BY ${c.order} LIMIT 8`
const explain = async (sql) => {
  const [rows] = await conn.query(`EXPLAIN ${sql}`)
  return rows.map((r) => `key=${r.key ?? 'NULL'} rows=${r.rows} extra=${r.Extra}`).join(' | ')
}
const tryRun = async (sql) => {
  try { await conn.query(sql); return 'OK' } catch (e) { return `FAIL(${e.code || e.message})` }
}
const report = async (title) => {
  console.log(`\n=== ${title} ===`)
  for (const c of CASES) {
    const ex = await explain(realSql(c))
    const run = await tryRun(realSql(c))
    const filesort = /filesort/i.test(ex)
    console.log(`${c.label}\n  EXPLAIN: ${ex}\n  执行: ${run}  ${filesort ? '⚠ filesort' : '✓ 免 filesort'}`)
  }
}

const [[ver]] = await conn.query(`SELECT VERSION() v, @@GLOBAL.sort_buffer_size g, @@SESSION.sort_buffer_size s,
  (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL) rows_total,
  (SELECT ROUND(MAX(LENGTH(\`fileTree\`))/1024,1) FROM share) max_fileTree_kb`)
console.log(`目标库 ${TARGET.host}:${TARGET.port}/${TARGET.database}`)
console.log(`MySQL ${ver.v} | sort_buffer_size global=${ver.g} session=${ver.s} | share ${ver.rows_total} 行 | fileTree 最大 ${ver.max_fileTree_kb}KB`)
console.log(`模式: ${APPLY ? 'APPLY（会写库）' : 'DRY-RUN（只读）'}${PERSIST ? ` + SET PERSIST sort_buffer_size=${PERSIST}` : ''}`)

const [idxList] = await conn.query('SHOW INDEX FROM share')
console.log(`现有索引: ${[...new Set(idxList.map((r) => r.Key_name))].join(', ')}`)

await report(APPLY ? '变更前' : '当前状态')

if (APPLY) {
  console.log('\n=== 建索引 ===')
  for (const idx of INDEXES) {
    const [exists] = await conn.query(
      'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1',
      ['share', idx.name]
    )
    if (exists.length) { console.log(`跳过（已存在）: ${idx.name}`); continue }
    await conn.query(`ALTER TABLE share ADD INDEX ${idx.name} (${idx.cols})`)
    console.log(`已创建: ${idx.name} (${idx.cols.replace(/`/g, '')})`)
  }
  await conn.query('ANALYZE TABLE share')
  console.log('ANALYZE TABLE share 完成')

  if (PERSIST) {
    console.log('\n=== sort_buffer_size 持久化 ===')
    try {
      await conn.query(`SET PERSIST sort_buffer_size = ${Number(PERSIST)}`)
      const [[after]] = await conn.query('SELECT @@GLOBAL.sort_buffer_size g')
      console.log(`SET PERSIST 成功，global 现为 ${after.g}（写入 mysqld-auto.cnf，重启不丢）`)
    } catch (e) {
      console.log(`⚠ SET PERSIST 失败: ${e.message}`)
      try {
        await conn.query(`SET GLOBAL sort_buffer_size = ${Number(PERSIST)}`)
        console.log('已退化为 SET GLOBAL（重启后失效，需把参数写进 MySQL 配置文件）')
      } catch (e2) { console.log(`⚠ SET GLOBAL 也失败: ${e2.message}`) }
    }
  }

  await report('变更后')
} else {
  console.log('\n[DRY-RUN] 未做任何写入。加 --apply 执行建索引。')
}

await conn.end()
