import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 8000
})
const [perms] = await conn.query(
  `SELECT p.name, r.name AS role FROM permissions p
   LEFT JOIN role_permissions rp ON rp.permissionId = p.id
   LEFT JOIN roles r ON r.id = rp.roleId
   WHERE p.resource = 'data-permission' AND p.deletedAt IS NULL`
)
console.table(perms.length ? perms : [{ info: 'no data-permission codes in DB' }])
await conn.end()
