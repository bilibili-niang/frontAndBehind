// 扫描候选 CloudFront IP 找 image.tmdb.org 可达者（208.108 之前测得 108.138.246.60 可用，再验证一批）
import https from 'node:https'
const ips = ['108.138.246.60', '18.239.199.91', '108.157.142.72', '2600:9000:24b9:a000:14:41bb:de80:93a1']
for (const ip of ips) {
  if (ip.includes(':')) continue
  const out = await new Promise<string>((resolve) => {
    const req = https.get({ host: ip, path: '/t/p/w500/abKwcuNbavcIGEFGTtLV11GT0dZ.jpg', servername: 'image.tmdb.org', headers: { host: 'image.tmdb.org' }, timeout: 8000 }, res => {
      resolve(`status=${res.statusCode} len=${res.headers['content-length']}`)
      res.resume()
    })
    req.on('timeout', () => { req.destroy(); resolve('timeout') })
    req.on('error', (e) => resolve(`err=${e.message.slice(0, 30)}`))
  })
  console.log(ip, '->', out)
}
process.exit(0)
