// 生产部署探活（Node 代发，公司 shell 直连不通外网）
import https from 'node:https'
const get = (url) => new Promise((resolve) => {
  const req = https.get(url, { timeout: 20000 }, (res) => {
    let body = ''
    res.on('data', (c) => (body += c))
    res.on('end', () => resolve({ status: res.statusCode, body: body.slice(0, 150) }))
  })
  req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: 'timeout' }) })
  req.on('error', (e) => resolve({ status: 0, body: e.message }))
})
const main = async () => {
  for (const url of ['https://api.fight4beauty.com/api/health', 'https://api.fight4beauty.com/api/share/platforms']) {
    const r = await get(url)
    console.log(url.split('.com')[1], '→', r.status, r.body.slice(0, 100))
  }
}
main()
