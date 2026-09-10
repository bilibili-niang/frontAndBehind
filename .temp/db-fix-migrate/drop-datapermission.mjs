// 数据权限模块清理：删 4 权限码关联 + 4 权限码 + DROP 空表（方案见 .docs/2026-09-02/）
import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 8000
})

const [before] = await conn.query(
  `SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema='admin_project' AND table_name='data_permissions'`
)
console.log('data_permissions 表存在:', before[0].n === 1)

// S1 角色权限关联
const [r1] = await conn.query(
  `DELETE FROM role_permissions WHERE permissionId IN
   (SELECT id FROM permissions WHERE resource='data-permission')`
)
console.log('S1 role_permissions 删除:', r1.affectedRows, '行')

// S2 权限码
const [r2] = await conn.query(`DELETE FROM permissions WHERE resource='data-permission'`)
console.log('S2 permissions 删除:', r2.affectedRows, '行')

// S3 DROP 空表（存在才删）
if (before[0].n === 1) {
  const [cnt] = await conn.query(`SELECT COUNT(*) AS n FROM data_permissions`)
  console.log('S3 表内行数:', cnt[0].n, '（应为 0）')
  if (cnt[0].n === 0) {
    await conn.query(`DROP TABLE data_permissions`)
    console.log('S3 DROP TABLE data_permissions 完成')
  }
}

// 验证
const [pv] = await conn.query(
  `SELECT (SELECT COUNT(*) FROM permissions) AS perm_total,
          (SELECT COUNT(*) FROM permissions WHERE resource='data-permission') AS dp_codes,
          (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='admin_project' AND table_name='data_permissions') AS dp_table`
)
console.log('验证:', JSON.stringify(pv[0]))
await conn.end()
