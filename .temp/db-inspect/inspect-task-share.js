const mysql = require('Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')
;(async () => {
  const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' })
  const [rows] = await conn.query("SELECT id, title, url, platform, linkStatus, linkCheckReason, fileTree, searchQuery, createdAt FROM share WHERE taskId='352e48ccecc443ec884be780c092ee8c' AND deletedAt IS NULL")
  for (const r of rows) {
    console.log('id:', r.id)
    console.log('title:', JSON.stringify(r.title))
    console.log('url:', r.url)
    console.log('platform:', r.platform, '| linkStatus:', r.linkStatus)
    console.log('searchQuery:', JSON.stringify(r.searchQuery))
    console.log('linkCheckReason:', JSON.stringify(r.linkCheckReason))
    const ft = typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree
    if (ft) {
      console.log('fileTree.version:', ft.version, '| fileCount:', ft.fileCount, '| totalSize:', ft.totalSize, '| truncated:', ft.truncated, '| probedAt:', ft.probedAt)
      const show = (n, d) => {
        const mb = n.size !== undefined ? ` (${(n.size / 1048576).toFixed(1)}MB)` : ''
        console.log(' '.repeat(d * 2 + 2) + (n.type === 'dir' ? '[D] ' : '[F] ') + n.name + mb)
        ;(n.children || []).slice(0, 6).forEach(c => show(c, d + 1))
      }
      show(ft.tree, 0)
    } else console.log('fileTree: NULL')
  }
  await conn.end()
})().catch(e => { console.error('ERR:', e.message); process.exit(1) })
