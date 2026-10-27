#!/usr/bin/env node
/**
 * CONNECT 隧道辅助（临时运维工具，2026-10-26 本机 DNS 故障期间使用）
 * 用法：node connect-tunnel.js <proxyHost> <proxyPort> <targetHost> <targetPort>
 * 作为 ssh ProxyCommand 使用：经 HTTP 代理 CONNECT 隧道转发 stdin/stdout。
 * 目标主机名由代理解析（本机 DNS 不可用时依然可用）。
 */
const net = require('net')
const [, , proxyHost, proxyPort, targetHost, targetPort] = process.argv

const socket = net.connect(Number(proxyPort) || 3128, proxyHost)
let headerDone = false
let buf = Buffer.alloc(0)

socket.on('connect', () => {
  socket.write(`CONNECT ${targetHost}:${targetPort} HTTP/1.1\r\nHost: ${targetHost}:${targetPort}\r\n\r\n`)
})

socket.on('data', (d) => {
  if (headerDone) {
    process.stdout.write(d)
    return
  }
  buf = Buffer.concat([buf, d])
  const idx = buf.indexOf('\r\n\r\n')
  if (idx === -1) return
  const head = buf.slice(0, idx).toString()
  const rest = buf.slice(idx + 4)
  const statusLine = head.split('\r\n')[0]
  if (!/^HTTP\/1\.[01] 200/.test(statusLine)) {
    process.stderr.write(`CONNECT failed: ${statusLine}\n`)
    process.exit(1)
  }
  headerDone = true
  if (rest.length) process.stdout.write(rest)
  process.stdin.pipe(socket)
})

socket.on('error', (e) => {
  process.stderr.write(`proxy error: ${e.message}\n`)
  process.exit(1)
})

process.stdin.on('error', () => {})
process.on('SIGINT', () => process.exit(0))
