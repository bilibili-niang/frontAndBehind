// 一次性运维脚本：远程 admin_project.share 表完整镜像到本机 MySQL（本地实验环境隔离用）
// 远程连接只读（仅 SELECT/SHOW），本地写 admin_project 库
// 用法：node copy-share-table.js [--with-category]（--with-category 顺带复制 shareCategory 小表）
const mysql = require('Z:/frontAndBehind/backend/node_modules/mysql2/promise')

const REMOTE = {
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', connectTimeout: 8000
}
const LOCAL = { host: '127.0.0.1', port: 3306, user: 'root', password: '123456', connectTimeout: 5000 }
const BATCH = 200

async function main() {
  const withCategory = process.argv.includes('--with-category')
  const remote = await mysql.createConnection(REMOTE)
  const local = await mysql.createConnection(LOCAL)
  console.log('已连接：远程(只读) + 本地')

  // 1. 本地建库
  await local.query('CREATE DATABASE IF NOT EXISTS admin_project CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
  await local.query('USE admin_project')

  // 2. 目标表存在则拒绝执行（防覆盖既有本地数据）
  const [existing] = await local.query('SHOW TABLES LIKE "share"')
  if (existing.length) {
    console.error('❌ 本地 admin_project.share 已存在，脚本拒绝覆盖。如需重灌请先手动 DROP。')
    process.exit(1)
  }

  // 3. 远程 DDL → 本地建表（结构/索引/字符集与远程一致）
  const [ddlRows] = await remote.query('SHOW CREATE TABLE share')
  const ddl = ddlRows[0]['Create Table']
  // 校验：确认无物理外键依赖父表（sequelize 惯例无 FK；有则停下人工评估）
  if (/FOREIGN KEY/i.test(ddl)) {
    console.error('❌ share 表含物理外键，需先复制父表，脚本停下。DDL 摘要：', ddl.match(/FOREIGN KEY[^\n]*/))
    process.exit(1)
  }
  await local.query(ddl)
  console.log('✅ 本地 share 表已按远程 DDL 建立')

  // 4. 游标分批流式复制（id 为 CHAR(32)，取字符串序稳定游标）
  const tables = withCategory ? ['share', 'shareCategory'] : ['share']
  for (const table of tables) {
    if (table === 'shareCategory') {
      const [ex] = await local.query('SHOW TABLES LIKE "shareCategory"')
      if (!ex.length) {
        const [d] = await remote.query('SHOW CREATE TABLE shareCategory')
        await local.query(d[0]['Create Table'])
      }
    }
    // JSON 列：mysql2 读出为对象，回插前必须显式 stringify
    const [jsonCols] = await remote.query(
      "SELECT COLUMN_NAME name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='admin_project' AND TABLE_NAME=? AND DATA_TYPE='json'",
      [table]
    )
    const jsonSet = new Set(jsonCols.map(c => c.name))
    if (jsonSet.size) console.log(`${table} JSON 列:`, [...jsonSet].join(', '))

    const [countRow] = await remote.query(`SELECT COUNT(*) n FROM ${table}`)
    const total = countRow[0].n
    console.log(`\n开始复制 ${table}（远程共 ${total} 行，批大小 ${BATCH}）`)
    let cursor = ''
    let copied = 0
    const t0 = Date.now()
    while (true) {
      const [rows] = cursor
        ? await remote.query(`SELECT * FROM ${table} WHERE id > ? ORDER BY id LIMIT ${BATCH}`, [cursor])
        : await remote.query(`SELECT * FROM ${table} ORDER BY id LIMIT ${BATCH}`)
      if (!rows.length) break
      const cols = Object.keys(rows[0])
      const placeholders = rows.map(() => `(${cols.map(() => '?').join(',')})`).join(',')
      await local.query(
        `INSERT INTO ${table} (${cols.map(c => `\`${c}\``).join(',')}) VALUES ${placeholders}`,
        rows.flatMap(r => cols.map(c => (jsonSet.has(c) && r[c] !== null && typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c])))
      )
      cursor = rows[rows.length - 1].id
      copied += rows.length
      if (copied % 1000 === 0 || copied === total) {
        console.log(`  ${copied}/${total}（${((Date.now() - t0) / 1000).toFixed(1)}s）`)
      }
      if (rows.length < BATCH) break
    }
    // 5. 对账
    const [localCount] = await local.query(`SELECT COUNT(*) n FROM ${table}`)
    console.log(`✅ ${table} 完成：远程 ${total} 行 → 本地 ${localCount[0].n} 行 ${total === localCount[0].n ? '一致' : '❌不一致！'}`)
  }

  // 6. 抽样内容对账（远程/本地各取 5 行关键列拼接 md5 对比）
  const [sample] = await remote.query('SELECT id, title, urlHash, platform, status, JSON_LENGTH(fileTree) ftLen FROM share ORDER BY id LIMIT 5')
  let mismatch = 0
  for (const s of sample) {
    const [l] = await local.query('SELECT id, title, urlHash, platform, status, JSON_LENGTH(fileTree) ftLen FROM share WHERE id = ?', [s.id])
    const same = l[0] && ['title', 'urlHash', 'platform', 'status', 'ftLen'].every(k => String(l[0][k]) === String(s[k]))
    if (!same) { mismatch += 1; console.log('  抽样不一致:', s.id) }
  }
  console.log(mismatch === 0 ? '✅ 抽样 5 行内容对账一致' : `❌ 抽样 ${mismatch} 行不一致`)
  console.log('\n全部完成。本地库：admin_project（127.0.0.1:3306, root）')
  await remote.end()
  await local.end()
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
