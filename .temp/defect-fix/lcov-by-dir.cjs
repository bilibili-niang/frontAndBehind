// 解析 lcov.info：按 src/ 一级目录统计行覆盖，定位覆盖率塌陷位置
const fs = require('fs')
const txt = fs.readFileSync('coverage/lcov.info', 'utf8')
const blocks = txt.split('end_of_record')
const dirs = {}
let totalLf = 0, totalLh = 0, totalFiles = 0
for (const b of blocks) {
  const m = b.match(/SF:(.+)\r?\n/)
  if (!m) continue
  const sf = m[1].replace(/\\/g, '/')
  const norm = b.replace(/\r/g, '')
  const lf = (norm.match(/LF:(\d+)/) || [])[1]
  const lh = (norm.match(/LH:(\d+)/) || [])[1]
  if (lf === undefined) continue
  const idx = sf.lastIndexOf('/src/')
  let rel = idx >= 0 ? sf.slice(idx + 5) : sf
  rel = rel.replace(/^src\//, '') // lcov 输出为相对路径 src\xxx 形态
  const parts = rel.split('/')
  const dir = parts.length > 1 ? parts[0] : '(根)'
  if (!dirs[dir]) dirs[dir] = { lf: 0, lh: 0, files: 0 }
  dirs[dir].lf += +lf
  dirs[dir].lh += +lh
  dirs[dir].files++
  totalLf += +lf
  totalLh += +lh
  totalFiles++
}
console.log('目录'.padEnd(16), '覆盖/总行'.padEnd(14), '覆盖率', '文件数')
for (const [d, v] of Object.entries(dirs).sort((a, b) => b[1].lf - a[1].lf)) {
  console.log(
    d.padEnd(16),
    (v.lh + '/' + v.lf).padEnd(14),
    (100 * v.lh / v.lf).toFixed(1) + '%',
    String(v.files)
  )
}
console.log('TOTAL', totalLh + '/' + totalLf, (100 * totalLh / totalLf).toFixed(2) + '%', totalFiles + ' 文件')
