import https from 'node:https'
import { Resolver } from 'node:dns'
import fs from 'node:fs'
function resolveVia(server: string, host: string): Promise<string[]> {
  const r = new Resolver()
  r.setServers([server])
  return new Promise((res, rej) => r.resolve4(host, (e, a) => e ? rej(e) : res(a)))
}
function get(url: URL, ip: string): Promise<{ status: number; body: string }> {
  return new Promise((res, rej) => {
    const req = https.get({ host: ip, path: url.pathname + url.search, servername: url.hostname, headers: { Host: url.hostname, 'user-agent': 'Mozilla/5.0 Chrome/126' }, timeout: 25000 }, (r) => {
      let body = ''
      r.on('data', (d: any) => { body += d })
      r.on('end', () => res({ status: r.statusCode || 0, body }))
    })
    req.on('error', rej)
    req.on('timeout', () => { req.destroy(new Error('timeout')) })
  })
}
async function main() {
  const host = 'api.fight4beauty.com'
  const ips = await resolveVia('223.5.5.5', host)
  console.log('公共DNS解析:', ips.join(', '))
  const url = new URL('https://' + host + '/sitemap.xml')
  for (const ip of ips.slice(0, 2)) {
    try {
      const { status, body } = await get(url, ip)
      console.log('HTTP', status, '· 大小', (body.length / 1024).toFixed(0) + 'KB')
      const lines = body.split('\n')
      const raw = lines.filter(l => /&(?![a-zA-Z]+;|#)/.test(l))
      const esc = lines.filter(l => /&amp;/.test(l))
      console.log('总行数:', lines.length, '· 裸&行:', raw.length, '· &amp;转义行:', esc.length)
      if (raw.length) raw.slice(0, 3).forEach(l => console.log('  仍裸: ' + l.trim().slice(0, 170)))
      const work = lines.find(l => l.includes('/share/work/'))
      console.log('work样本:', work ? work.trim().slice(0, 200) : '(无)')
      fs.writeFileSync('Z:/frontAndBehind/.temp/sitemap-prod-after.xml', body)
      return
    } catch (e: any) {
      console.log('IP ' + ip + ' 失败: ' + String(e?.message || e).slice(0, 60))
    }
  }
}
main().catch(e => { console.error('失败:', String(e?.message || e)); process.exit(1) })
