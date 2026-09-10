/**
 * 临时 webhook 接收器（R12 S2.4 端到端自测用）
 * 打印收到的 POST body 到 stdout，写 /tmp/zd-webhook-received.json
 * 用法：node .temp/webhook-receiver-0910.mjs（监听 39099）
 */
import http from 'node:http'
import fs from 'node:fs'

const server = http.createServer((req, res) => {
  let body = ''
  req.on('data', c => (body += c))
  req.on('end', () => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} headers=${JSON.stringify(req.headers['content-type'])}`)
    console.log('body:', body)
    try { fs.writeFileSync('Z:/frontAndBehind/.temp/share-health-alert-0910/webhook-received-0910.json', body) } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end('{"ok":true}')
  })
})
server.listen(39099, () => console.log('webhook receiver listening :39099'))
