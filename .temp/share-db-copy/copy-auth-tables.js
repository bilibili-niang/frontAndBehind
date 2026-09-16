// 补齐本地开发库的用户/权限三表（从远程只读复制，供 dev 自动放行与 roleMust 使用）
const mysql = require('Z:/frontAndBehind/backend/node_modules/mysql2/promise')

const REMOTE = {
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', connectTimeout: 8000
}
const LOCAL = { host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project' }
const TABLES = ['user', 'roles', 'user_roles']

async function main() {
  const remote = await mysql.createConnection(REMOTE)
  const local = await mysql.createConnection(LOCAL)
  for (const table of TABLES) {
    // 本地已有数据则跳过（防覆盖）
    const [[ex]] = await local.query(`SELECT COUNT(*) n FROM ${table}`)
    if (ex.n > 0) {
      console.log(`${table}: 本地已有 ${ex.n} 行，跳过`)
      continue
    }
    const [rows] = await remote.query(`SELECT * FROM ${table}`)
    if (!rows.length) {
      console.log(`${table}: 远程为空，跳过`)
      continue
    }
    const cols = Object.keys(rows[0])
    const placeholders = rows.map(() => `(${cols.map(() => '?').join(',')})`).join(',')
    await local.query(
      `INSERT INTO ${table} (${cols.map(c => `\`${c}\``).join(',')}) VALUES ${placeholders}`,
      rows.flatMap(r => cols.map(c => r[c]))
    )
    console.log(`${table}: ${rows.length} 行已复制`)
  }
  await remote.end()
  await local.end()
  console.log('完成')
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
