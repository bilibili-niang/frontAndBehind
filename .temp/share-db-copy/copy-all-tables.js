// 一次性运维脚本：远程 admin_project 所有表完整覆盖到本机 MySQL（用户明确要求全表覆盖）
// 远程连接只读（仅 SELECT/SHOW），本地 DROP + 重建 + 全量插入
// 用法：node copy-all-tables.js [--skip-app-log]（--skip-app-log 跳过 app_log/cron_log 大日志表）
const mysql = require('R:/frontAndBehind/backend/node_modules/mysql2/promise')

const REMOTE = {
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', connectTimeout: 8000
}
const LOCAL = { host: '127.0.0.1', port: 3306, user: 'root', password: '123456', connectTimeout: 5000 }
const BATCH = 500

async function main() {
  const skipLog = process.argv.includes('--skip-app-log')
  const remote = await mysql.createConnection(REMOTE)
  const local = await mysql.createConnection(LOCAL)
  console.log('已连接：远程(只读) + 本地')

  await local.query('CREATE DATABASE IF NOT EXISTS admin_project CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
  await local.query('USE admin_project')

  const [tables] = await remote.query('SHOW TABLES')
  const tableNames = tables.map(t => Object.values(t)[0])
    .filter(name => !(skipLog && (name === 'app_log' || name === 'cron_log')))

  const report = []
  for (const table of tableNames) {
    // 覆盖语义：先 DROP 本地旧表
    await local.query(`DROP TABLE IF EXISTS \`${table}\``)
    const [ddlRows] = await remote.query(`SHOW CREATE TABLE \`${table}\``)
    const ddl = ddlRows[0]['Create Table']
    if (/FOREIGN KEY/i.test(ddl)) {
      console.error(`❌ ${table} 含物理外键，需先复制父表，跳过（DDL 摘要：`, ddl.match(/FOREIGN KEY[^\n]*/), '）')
      report.push([table, 'SKIP-FK'])
      continue
    }
    await local.query(ddl)

    const [jsonCols] = await remote.query(
      "SELECT COLUMN_NAME name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='admin_project' AND TABLE_NAME=? AND DATA_TYPE='json'",
      [table]
    )
    const jsonSet = new Set(jsonCols.map(c => c.name))

    const [countRow] = await remote.query(`SELECT COUNT(*) n FROM \`${table}\``)
    const total = countRow[0].n
    if (total === 0) { report.push([table, 0]); console.log(`✅ ${table}: 0 行（仅建表）`); continue }

    // 找主键列做游标（所有表主键均为 id 或有 id 列；无 id 表退化为 OFFSET 分页）
    const hasId = /`id`/.test(ddl)
    let copied = 0
    const t0 = Date.now()
    if (hasId) {
      let cursor = ''
      while (true) {
        const [rows] = cursor
          ? await remote.query(`SELECT * FROM \`${table}\` WHERE \`id\` > ? ORDER BY \`id\` LIMIT ${BATCH}`, [cursor])
          : await remote.query(`SELECT * FROM \`${table}\` ORDER BY \`id\` LIMIT ${BATCH}`)
        if (!rows.length) break
        await insertRows(local, table, rows, jsonSet)
        cursor = String(rows[rows.length - 1].id)
        copied += rows.length
        if (rows.length < BATCH) break
      }
    } else {
      for (let offset = 0; offset < total; offset += BATCH) {
        const [rows] = await remote.query(`SELECT * FROM \`${table}\` LIMIT ${BATCH} OFFSET ${offset}`)
        if (!rows.length) break
        await insertRows(local, table, rows, jsonSet)
        copied += rows.length
      }
    }
    const [localCount] = await local.query(`SELECT COUNT(*) n FROM \`${table}\``)
    const lc = localCount[0].n
    const ok = lc === total
    report.push([table, ok ? total : `${total}→${lc}❌`])
    console.log(`${ok ? '✅' : '❌'} ${table}: ${total} → ${lc}（${((Date.now() - t0) / 1000).toFixed(1)}s）`)
  }

  console.log('\n===== 对账报表 =====')
  for (const [t, r] of report) console.log(`${t}: ${r}`)
  console.log(`共 ${report.length} 张表`)
  await remote.end()
  await local.end()
}

async function insertRows(local, table, rows, jsonSet) {
  const cols = Object.keys(rows[0])
  const placeholders = rows.map(() => `(${cols.map(() => '?').join(',')})`).join(',')
  await local.query(
    `INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(',')}) VALUES ${placeholders}`,
    rows.flatMap(r => cols.map(c => (jsonSet.has(c) && r[c] !== null && typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c])))
  )
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
