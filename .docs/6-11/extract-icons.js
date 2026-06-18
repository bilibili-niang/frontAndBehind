const fs = require('fs')
const path = require('path')
const c = fs.readFileSync(path.resolve(__dirname, '../../frontApps/packages/ui/src/components/icon/icon.js'), 'utf8')
const m = c.match(/id="icon-[a-zA-Z0-9_-]+"/g) || []
const ids = [...new Set(m)].map(s => s.replace(/id="icon-(.+)"/, '$1')).sort()
console.log('Total:', ids.length)
console.log(ids.join('\n'))
