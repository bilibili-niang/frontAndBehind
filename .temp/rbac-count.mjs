import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000
})
const [rows] = await conn.query(`
  SELECT 'users' t, COUNT(*) n FROM user UNION ALL
  SELECT 'roles', COUNT(*) FROM roles UNION ALL
  SELECT 'permissions', COUNT(*) FROM permissions UNION ALL
  SELECT 'user_roles', COUNT(*) FROM user_roles UNION ALL
  SELECT 'role_permissions', COUNT(*) FROM role_permissions UNION ALL
  SELECT 'menus', COUNT(*) FROM menus UNION ALL
  SELECT 'data_permissions', COUNT(*) FROM data_permissions
`)
console.table(rows)
const [dist] = await conn.query(`
  SELECT r.name AS role, COUNT(rp.permissionId) AS perm_count
  FROM roles r LEFT JOIN role_permissions rp ON rp.roleId = r.id
  GROUP BY r.name
`)
console.table(dist)
const [types] = await conn.query(`SELECT type, COUNT(*) n FROM permissions GROUP BY type`)
console.table(types)
await conn.end()
