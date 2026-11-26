import fs from 'node:fs'
async function main() {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://api.fight4beauty.com/sitemap.xml', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/126' }, signal: AbortSignal.timeout(25000) })
      console.log('HTTP', r.status)
      const body = await r.text()
      const lines = body.split('\n')
      const raw = lines.filter(l => /&(?![a-zA-Z]+;|#)/.test(l))
      const escaped = lines.filter(l => /&amp;/.test(l))
      console.log('总行数:', lines.length, '· 裸&行:', raw.length, '· 含&amp;转义行:', escaped.length)
      if (raw.length) raw.slice(0, 3).forEach(l => console.log('  仍裸: ' + l.trim().slice(0, 160)))
      if (escaped.length) console.log('  转义样本: ' + escaped[0].trim().slice(0, 180))
      const workSample = lines.find(l => l.includes('/share/work/'))
      console.log('work URL 样本:', workSample ? workSample.trim().slice(0, 200) : '(未见 work URL)')
      fs.writeFileSync('Z:/frontAndBehind/.temp/sitemap-prod-after.xml', body)
      return
    } catch (e: any) {
      console.log('第' + (i + 1) + '次抓取失败: ' + String(e?.cause?.code || e?.message).slice(0, 60))
      await new Promise(res => setTimeout(res, 5000))
    }
  }
}
main().catch(e => { console.error('失败:', String(e?.message || e)); process.exit(1) })
