import fs from 'node:fs'
async function main() {
  const r = await fetch('https://api.fight4beauty.com/sitemap.xml', { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(30000) })
  console.log('HTTP', r.status, '长度头:', r.headers.get('content-length'), '类型:', r.headers.get('content-type'))
  const body = await r.text()
  fs.writeFileSync('Z:/frontAndBehind/.temp/sitemap-prod.xml', body)
  const lines = body.split('\n')
  console.log('总行数:', lines.length)
  console.log('=== 头 2 行 ===')
  console.log(lines.slice(0, 2).join('\n').slice(0, 400))
  const idx = 126320
  console.log('=== 126319-126323 行（0基126318-126322）===')
  for (let i = 126318; i <= 126322 && i < lines.length; i++) {
    console.log((i+1) + ': ' + lines[i].slice(0, 280))
  }
  const bad = lines[126320] || ''
  const amp = bad.match(/&[a-zA-Z0-9]*[^a-zA-Z0-9;][^<]*/)
  console.log('=== 该行 & 上下文 ===', amp ? amp[0].slice(0, 200) : '(未见&)')
}
main().catch(e => { console.error('失败:', String(e?.message || e).slice(0, 200)); process.exit(1) })
