// doh.pub (腾讯) JSON API
import https from 'node:https'
const r: any = await new Promise((resolve) => {
  https.get({ host: '120.53.53.53', path: '/dns-query?name=image.tmdb.org&type=A', servername: 'dns.pub', headers: { host: 'dns.pub', accept: 'application/dns-json' }, timeout: 8000 }, res => {
    let b = ''; res.on('data', c => b += c); res.on('end', () => resolve(JSON.parse(b)))
  }).on('error', e => resolve({ err: e.message }))
})
console.log('Answer:', JSON.stringify((r.Answer || []).map((a: any) => a.data)))
process.exit(0)
