/**
 * 网络连通性探针（.temp/magnet-file-tree/）
 * 逐个 ping DHT 引导节点 + 探测 .torrent HTTP 镜像，输出原始结果/错误，
 * 用于区分「UDP 被墙 / 引导节点 DNS 污染 / 镜像不可达」。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/probe-net.mts
 */
import dgram from 'node:dgram'
import { encode, decode } from './bencode'

const BOOTSTRAP = [
  'router.bittorrent.com:6881',
  'router.utorrent.com:6881',
  'dht.transmissionbt.com:6881',
  'router.bitcomet.com:6881',
  'dht.libtorrent.org:6881',
  'dht.aelaris.com:6881'
]

async function pingNode(addr: string): Promise<string> {
  const [host, portStr] = addr.split(':')
  const socket = dgram.createSocket('udp4')
  const myId = Buffer.from('0123456789012345678901234567890123456789'.slice(0, 40), 'hex')
  const msg = encode({ t: Buffer.from('pp'), y: 'q', q: 'ping', a: { id: myId } })
  // 所有结束路径必须 close socket，否则 dgram 柄挂住事件循环，进程打印完结果也不退出
  return new Promise((resolve) => {
    let settled = false
    const finish = (text: string) => {
      if (settled) return
      settled = true
      try {
        socket.close()
      } catch {
        /* 已关 */
      }
      resolve(text)
    }
    const timer = setTimeout(() => finish(`${addr}: 超时（3s 无响应）`), 3000)
    socket.on('message', (m: Buffer) => {
      clearTimeout(timer)
      let info = ''
      try {
        const d = decode(m) as any
        info = d?.r ? `响应 r.id=${Buffer.from(d.r.id).length}B` : `y=${d?.y?.toString?.() || '?'}`
      } catch {
        info = `非 KRPC 包 ${m.length}B`
      }
      finish(`${addr}: ${info}（${m.length}B）`)
    })
    socket.on('error', (e) => {
      clearTimeout(timer)
      finish(`${addr}: socket 错误 ${e.message}`)
    })
    socket.send(msg, Number(portStr), host, (err) => {
      if (err) {
        clearTimeout(timer)
        finish(`${addr}: 发送失败 ${err.message}`)
      }
    })
  })
}

async function probeHttp(url: string): Promise<string> {
  const t0 = Date.now()
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'user-agent': 'Mozilla/5.0' } })
    const buf = Buffer.from(await res.arrayBuffer())
    return `${url}: HTTP ${res.status} ${buf.length}B 首字节=${buf[0] !== undefined ? String.fromCharCode(buf[0]) : '-'}（${Date.now() - t0}ms）`
  } catch (e: any) {
    return `${url}: ${e?.cause?.code || e?.name || ''} ${e?.message?.slice(0, 80)}（${Date.now() - t0}ms）`
  }
}

async function main() {
  console.log('==== DHT 引导节点（UDP ping）====')
  for (const b of BOOTSTRAP) {
    console.log(await pingNode(b))
  }
  console.log('==== HTTP .torrent 镜像 ====')
  const ih = '08ada5a7a6183aae1e09d831df6748d566095a10'
  for (const u of [`https://itorrents.org/torrent/${ih}.torrent`, `https://torrent.itorr.app/torrent/${ih}.torrent`]) {
    console.log(await probeHttp(u))
  }
}

main().catch((e) => {
  console.error('[fatal]', e)
  process.exit(1)
})
