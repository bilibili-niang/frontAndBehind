import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root',
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  multipleStatements: true,
})

// 1. 备份三表数据到 .temp/perm-audit/backup/
const backupDir = path.resolve(process.cwd(), '../../../.temp/perm-audit/backup')
fs.mkdirSync(backupDir, { recursive: true })
for (const t of ['permissions', 'role_permissions', 'menus']) {
  const [rows] = await conn.query(`SELECT * FROM \`${t}\``)
  fs.writeFileSync(path.join(backupDir, `${t}.json`), JSON.stringify(rows, null, 1))
  console.log(`[backup] ${t}: ${(rows as any[]).length} 行`)
}

// 2. 提权 admin 测试账号到 admin 角色（替换原 user 角色绑定）
const [[adminUser]] = await conn.query(`SELECT id FROM user WHERE userName='admin'`)
const [[adminRole]] = await conn.query(`SELECT id FROM roles WHERE name='admin'`)
const [[userRole]] = await conn.query(`SELECT id FROM roles WHERE name='user'`)
await conn.query(`DELETE FROM user_roles WHERE userId=? AND roleId=?`, [adminUser.id, userRole.id])
await conn.query(`DELETE FROM user_roles WHERE userId=? AND roleId=?`, [adminUser.id, adminRole.id])
await conn.query(`INSERT INTO user_roles (id, userId, roleId) VALUES (UUID(), ?, ?)`, [adminUser.id, adminRole.id])
console.log('[upgrade] admin 账号已绑定 admin 角色')

// 3. DROP 三张废弃表
for (const t of ['permissions', 'role_permissions', 'menus']) {
  await conn.query(`DROP TABLE IF EXISTS \`${t}\``)
  console.log(`[drop] ${t} 已删除`)
}

// 4. 校验
const [tables] = await conn.query(`SHOW TABLES`)
const names = (tables as any[]).map(r => Object.values(r)[0])
console.log('[verify] 权限相关剩余表:', names.filter((n: string) => /role|perm|menu/i.test(n)))
const [[cnt]] = await conn.query(`SELECT COUNT(*) c FROM user_roles`)
console.log('[verify] user_roles 行数:', cnt.c)
await conn.end()
