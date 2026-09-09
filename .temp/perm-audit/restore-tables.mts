// 生产兼容性恢复：生产还跑旧代码（查 permissions/role_permissions/menus 三表），
// 从备份 JSON 按原始 DDL 重建表并回填数据，待新代码部署后再删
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

const backupDir = path.resolve(process.cwd(), '../../../.temp/perm-audit/backup')

// 原始 DDL（与 git HEAD 的 init-permission-tables.ts 一致，含缺列补齐）
const ddl: Record<string, string[]> = {
  permissions: [
    `CREATE TABLE IF NOT EXISTS permissions (
      id CHAR(36) PRIMARY KEY,
      createdAt DATETIME NULL,
      updatedAt DATETIME NULL,
      deletedAt DATETIME NULL,
      name VARCHAR(100) NOT NULL,
      displayName VARCHAR(100) NOT NULL,
      type VARCHAR(20) NOT NULL,
      resource VARCHAR(50) NOT NULL,
      action VARCHAR(20) NOT NULL,
      parentId VARCHAR(36) NULL,
      sort INT DEFAULT 0,
      status TINYINT DEFAULT 1,
      UNIQUE KEY permissions_name_unique (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ],
  role_permissions: [
    `CREATE TABLE IF NOT EXISTS role_permissions (
      id CHAR(36) PRIMARY KEY,
      createdAt DATETIME NULL,
      updatedAt DATETIME NULL,
      deletedAt DATETIME NULL,
      roleId CHAR(36) NOT NULL,
      permissionId CHAR(36) NOT NULL,
      UNIQUE KEY role_permissions_role_permission_unique (roleId, permissionId)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ],
  menus: [
    `CREATE TABLE IF NOT EXISTS menus (
      id CHAR(36) PRIMARY KEY,
      createdAt DATETIME NULL,
      updatedAt DATETIME NULL,
      deletedAt DATETIME NULL,
      name VARCHAR(100) NOT NULL,
      path VARCHAR(200) NULL,
      component VARCHAR(200) NULL,
      icon VARCHAR(100) NULL,
      permission VARCHAR(100) NULL,
      parentId VARCHAR(36) NULL,
      sort INT DEFAULT 0,
      hidden TINYINT DEFAULT 0,
      keepAlive TINYINT DEFAULT 0,
      status TINYINT DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ],
}

for (const table of ['permissions', 'role_permissions', 'menus']) {
  await conn.query(ddl[table].join('; '))
  const rows = JSON.parse(fs.readFileSync(path.join(backupDir, `${table}.json`), 'utf-8'))
  await conn.query(`DELETE FROM \`${table}\``)
  let n = 0
  const toMysqlDate = (v: unknown) => {
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      return v.replace('T', ' ').replace(/\.\d+Z$/, '')
    }
    return v
  }
  for (const row of rows) {
    const cols = Object.keys(row)
    const placeholders = cols.map(() => '?').join(',')
    await conn.query(
      `INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(',')}) VALUES (${placeholders})`,
      cols.map(c => toMysqlDate((row as any)[c]))
    )
    n++
  }
  console.log(`[restore] ${table}: 建表+回填 ${n} 行`)
}

// 校验：旧代码登录链路（user_roles → roles → role_permissions → permissions）能否跑通
const [check] = await conn.query(`
  SELECT u.userName, r.name AS roleName, COUNT(p.id) AS permCount
  FROM user_roles ur
  JOIN user u ON u.id = ur.userId
  JOIN roles r ON r.id = ur.roleId
  LEFT JOIN role_permissions rp ON rp.roleId = r.id
  LEFT JOIN permissions p ON p.id = rp.permissionId
  GROUP BY u.userName, r.name`)
console.log('[verify] 旧代码权限链路:', JSON.stringify(check))
await conn.end()
