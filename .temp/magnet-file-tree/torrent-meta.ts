/**
 * torrent-meta — 磁力 infohash → 种子元数据（info dict 原始字节 + 解码值），零依赖
 *
 * 两条策略按序尝试（--no-http / --no-dht 可各自关闭）：
 *  1. httpCache：itorrents.org 按 infohash 缓存的 .torrent 镜像（快，命中即回）；
 *     info 的 SHA1 必须按 .torrent 内原始字节校验（decodeTopDictRanges 取区间）
 *  2. dht：BEP5 迭代 get_peers 收 peer（IPv4）→ BEP3 握手 → BEP10 扩展握手 →
 *     BEP9 ut_metadata 16KB 分片拉取 info dict，拼装后 SHA1(info)==btih 校验（防恶意 peer）
 *
 * 所有网络动作带超时；整条抓取受 budgetMs 总预算约束（DHT 找 peer 占前 55%），
 * 失败返回 null 由调用方决定重试/放弃。
 */
import dgram from 'node:dgram'
import net from 'node:net'
import crypto from 'node:crypto'
import { decode, decodeEx, decodeTopDictRanges, encode, type BencodeValue } from './bencode'

export interface TorrentMeta {
  infoBytes: Buffer
  info: Record<string, BencodeValue>
  via: 'http' | 'dht'
  peersSeen: number
}

export interface FetchMetaOptions {
  /** 单个 infohash 的总预算 ms（HTTP + DHT + peer 全在内） */
  budgetMs: number
  allowHttp: boolean
  allowDht: boolean
  /** --verbose 调试日志 */
  log?: (line: string) => void
}

const METADATA_PIECE = 16 * 1024
/** BEP9 上限 1000 片 ≈ 16MB（info dict 超过即为异常） */
const METADATA_MAX = METADATA_PIECE * 1000
const DHT_BOOTSTRAP = [
  { host: 'router.bittorrent.com', port: 6881 },
  { host: 'router.utorrent.com', port: 6881 },
  { host: 'dht.transmissionbt.com', port: 6881 },
  { host: 'router.bitcomet.com', port: 6881 },
  { host: 'dht.libtorrent.org', port: 6881 }
]
const httpMirrors = (hex: string) => [`https://itorrents.org/torrent/${hex}.torrent`]

const sha1 = (buf: Buffer) => crypto.createHash('sha1').update(buf).digest()

export async function fetchTorrentMeta(infohashHex: string, opts: FetchMetaOptions): Promise<TorrentMeta | null> {
  const ih = Buffer.from(infohashHex, 'hex')
  if (ih.length !== 20) return null
  const deadline = Date.now() + opts.budgetMs
  if (opts.allowHttp) {
    const meta = await fetchViaHttp(ih, deadline)
    if (meta) return { ...meta, via: 'http', peersSeen: 0 }
  }
  if (opts.allowDht && Date.now() < deadline) {
    const meta = await fetchViaDht(ih, deadline, opts)
    if (meta) return { ...meta, via: 'dht' }
  }
  return null
}

// ---------- 策略一：HTTP .torrent 镜像 ----------

async function fetchViaHttp(ih: Buffer, deadline: number): Promise<Omit<TorrentMeta, 'via' | 'peersSeen'> | null> {
  const hex = ih.toString('hex')
  for (const url of httpMirrors(hex)) {
    if (Date.now() > deadline) return null
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(Math.max(1000, Math.min(12000, deadline - Date.now()))),
        headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) zandian-magnet-tree/1.0', accept: '*/*' }
      })
      if (!res.ok) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length < 64 || buf.length > 16 * 1024 * 1024 || buf[0] !== 0x64) continue
      const parsed = decodeTopDictRanges(buf)
      const range = parsed?.ranges.info
      if (!parsed || !range || !Buffer.isBuffer(parsed.value.info)) continue
      if (!sha1(buf.subarray(range[0], range[1])).equals(ih)) continue
      return { infoBytes: Buffer.from(buf.subarray(range[0], range[1])), info: parsed.value.info }
    } catch {
      /* 镜像失败换下一个 */
    }
  }
  return null
}

// ---------- 策略二：DHT + ut_metadata ----------

interface PeerAddr {
  host: string
  port: number
}

async function fetchViaDht(ih: Buffer, deadline: number, opts: FetchMetaOptions): Promise<Omit<TorrentMeta, 'via'> | null> {
  const log = opts.log ?? (() => {})
  const socket = dgram.createSocket('udp4')
  await new Promise<void>((resolve) => socket.bind(() => resolve()))
  const myId = crypto.randomBytes(20)
  const myPeerId = crypto.randomBytes(20)
  const pending = new Map<string, { resolve: (r: any) => void; timer: NodeJS.Timeout }>()
  let tid = 0
  socket.on('message', (msg: Buffer) => {
    try {
      const m = decode(msg) as any
      if (!m || !Buffer.isBuffer(m.t)) return
      const key = m.t.toString('latin1')
      const p = pending.get(key)
      if (p) {
        clearTimeout(p.timer)
        pending.delete(key)
        // decode 的字节串是 Buffer，y 必须转字符串比较（曾因 === 'r' 恒 false 丢弃全部响应）
        p.resolve(m.y?.toString?.() === 'r' ? m.r : null)
      }
    } catch {
      /* 坏包忽略 */
    }
  })
  socket.on('error', () => {
    /* 绑定/发送错误：各查询按自己的超时收尾 */
  })
  const closeSocket = () => {
    try {
      socket.close()
    } catch {
      /* 已关 */
    }
  }

  const query = (addr: PeerAddr, q: string, a: Record<string, BencodeValue>): Promise<any> =>
    new Promise((resolve) => {
      const t = Buffer.from([(tid >> 8) & 0xff, tid & 0xff])
      tid = (tid + 1) & 0xffff
      const key = t.toString('latin1')
      const timer = setTimeout(() => {
        pending.delete(key)
        resolve(null)
      }, 4000)
      pending.set(key, { resolve, timer })
      socket.send(encode({ t, y: 'q', q, a }), addr.port, addr.host, (err) => {
        if (err) {
          clearTimeout(timer)
          pending.delete(key)
          resolve(null)
        }
      })
    })

  // ---- 阶段一：迭代 get_peers（预算前 55%，Kademlia 距离最近优先）----
  const nodes = new Map<string, PeerAddr & { id: Buffer }>()
  const peers = new Map<string, PeerAddr>()
  const queried = new Set<string>()
  const addNode = (id: Buffer, host: string, port: number) => {
    if (!host || port <= 0 || port > 65535) return
    const key = `${host}:${port}`
    if (!nodes.has(key)) nodes.set(key, { host, port, id })
  }
  for (const b of DHT_BOOTSTRAP) addNode(Buffer.alloc(20), b.host, b.port)
  const closer = (a: Buffer, b: Buffer) => {
    for (let i = 0; i < 20; i++) {
      const xa = a[i] ^ ih[i]
      const xb = b[i] ^ ih[i]
      if (xa !== xb) return xa - xb
    }
    return 0
  }
  const lookupEnd = Date.now() + Math.floor(Math.max(0, deadline - Date.now()) * 0.55)
  let rounds = 0
  while (Date.now() < lookupEnd && peers.size < 32 && rounds < 24) {
    rounds++
    const batch = [...nodes.entries()]
      .filter(([key]) => !queried.has(key))
      .sort((x, y) => closer(x[1].id, y[1].id))
      .slice(0, 12)
    if (!batch.length) break
    const replies = await Promise.all(
      batch.map(async ([key, n]) => {
        queried.add(key)
        return { n, r: await query(n, 'get_peers', { id: myId, info_hash: ih }) }
      })
    )
    let gotReplies = 0
    for (const { n, r } of replies) {
      if (!r) continue
      gotReplies++
      if (Buffer.isBuffer(r.id) && r.id.length === 20) addNode(r.id, n.host, n.port)
      if (Array.isArray(r.values)) {
        for (const v of r.values) {
          if (!Buffer.isBuffer(v)) continue
          if (v.length === 6) {
            const host = `${v[0]}.${v[1]}.${v[2]}.${v[3]}`
            const port = v.readUInt16BE(4)
            peers.set(`${host}:${port}`, { host, port })
          } // 18 字节为 IPv6 peer，本脚本不支持，跳过
        }
      }
      if (Buffer.isBuffer(r.nodes)) {
        const nb = r.nodes
        for (let i = 0; i + 26 <= nb.length; i += 26) {
          addNode(nb.subarray(i, i + 20), `${nb[i + 20]}.${nb[i + 21]}.${nb[i + 22]}.${nb[i + 23]}`, nb.readUInt16BE(i + 24))
        }
      }
    }
    log(`[dht] round=${rounds} replies=${gotReplies}/${batch.length} nodes=${nodes.size} peers=${peers.size}`)
  }

  // ---- 阶段二：分批连 peer 拉 ut_metadata，任一成功即回 ----
  let result: Buffer | null = null
  const list = [...peers.values()]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  const BATCH = 4
  for (let i = 0; i < list.length && !result && Date.now() < deadline; i += BATCH) {
    const got = await Promise.all(list.slice(i, i + BATCH).map((p) => peerFetchMetadata(p, ih, myPeerId, deadline, log)))
    result = got.find((g): g is Buffer => !!g) ?? null
  }
  closeSocket()
  if (!result) return null
  const info = decode(result)
  if (!info || typeof info !== 'object' || Array.isArray(info) || Buffer.isBuffer(info)) return null
  return { infoBytes: result, info: info as Record<string, BencodeValue>, peersSeen: peers.size }
}

/** 单 peer：BEP3 握手 → BEP10 扩展握手 → BEP9 ut_metadata 分片拉取；返回原始 info dict 字节 */
function peerFetchMetadata(peer: PeerAddr, ih: Buffer, myPeerId: Buffer, deadline: number, log: (s: string) => void): Promise<Buffer | null> {
  const tag = `${peer.host}:${peer.port}`
  return new Promise((resolve) => {
    let settled = false
    let guard: NodeJS.Timeout
    let connectTimer: NodeJS.Timeout
    const sock = net.connect({ host: peer.host, port: peer.port })
    const done = (v: Buffer | null, why?: string) => {
      if (settled) return
      settled = true
      clearTimeout(guard)
      clearTimeout(connectTimer)
      if (why) log(`[peer ${tag}] ${why}`)
      sock.destroy()
      resolve(v)
    }
    guard = setTimeout(() => done(null, '总预算超时'), Math.max(4000, Math.min(deadline, Date.now() + 20000) - Date.now()))
    sock.setTimeout(10000, () => done(null, '10s 无数据'))
    sock.on('error', (e: any) => done(null, `连接错误 ${e?.code || e?.message || ''}`))
    connectTimer = setTimeout(() => done(null, '连接超时'), 8000)

    const reserved = Buffer.alloc(8)
    reserved[5] |= 0x10 // 本端声明支持 BEP10
    const handshake = Buffer.concat([
      Buffer.from([19]),
      Buffer.from('BitTorrent protocol', 'latin1'),
      reserved,
      ih,
      myPeerId
    ])

    let buf: Buffer = Buffer.alloc(0)
    let peerHsDone = false
    let metaId: number | null = null
    let metaSize = 0
    let pieces: (Buffer | null)[] = []
    let gotCount = 0
    let rejectCount = 0
    let nextReq = 0
    const WINDOW = 16
    const inflight = new Set<number>()

    const sendExt = (extId: number, dict: Record<string, BencodeValue>) => {
      // BT peer-wire 协议：握手之后的每条消息都要 4 字节 BE 长度前缀（漏写会被对端当垃圾字节 RST）
      const body = Buffer.concat([Buffer.from([20, extId]), encode(dict)])
      const frame = Buffer.alloc(4 + body.length)
      frame.writeUInt32BE(body.length, 0)
      body.copy(frame, 4)
      sock.write(frame)
    }
    const pump = () => {
      if (metaId == null || !metaSize) return
      const total = Math.ceil(metaSize / METADATA_PIECE)
      while (nextReq < total && inflight.size < WINDOW) {
        const piece = nextReq++
        inflight.add(piece)
        sendExt(metaId, { msg_type: 0, piece })
      }
    }

    sock.on('connect', () => {
      clearTimeout(connectTimer)
      sock.write(handshake)
    })
    sock.on('data', (chunk: Buffer) => {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk
      for (;;) {
        if (!peerHsDone) {
          if (buf.length < 68) return
          // 对端握手：pstr(1+19) + reserved(8) + info_hash(20) + peer_id(20)
          if (buf[0] !== 19 || buf.toString('latin1', 1, 20) !== 'BitTorrent protocol') return done(null, '握手非 BT 协议')
          if (!buf.subarray(28, 48).equals(ih)) return done(null, 'infohash 不符')
          if (!(buf[25] & 0x10)) return done(null, '对端无 BEP10') // 拿不到元数据
          buf = buf.subarray(68)
          peerHsDone = true
          log(`[peer ${tag}] 握手 OK`)
          sendExt(0, { m: { ut_metadata: 1 } })
          continue
        }
        if (buf.length < 4) return
        const len = buf.readUInt32BE(0)
        if (len === 0) {
          buf = buf.subarray(4)
          continue
        }
        if (len > 2 + METADATA_PIECE + 4096) return done(null)
        if (buf.length < 4 + len) return
        const msg = buf.subarray(4, 4 + len)
        buf = buf.subarray(4 + len)
        if (msg[0] !== 20) continue // 普通 BT 消息（interested 等）忽略
        const extId = msg[1]
        const payload = msg.subarray(2)
        if (extId === 0) {
          // 对端扩展握手：给出 ut_metadata 消息 id 与 metadata_size
          const d = decode(payload) as any
          const ut = d?.m?.ut_metadata
          const size = Number(d?.metadata_size ?? 0)
          log(`[peer ${tag}] 扩展握手 ut=${typeof ut === 'number' ? ut : '-'} size=${size}`)
          if (typeof ut !== 'number' || !Number.isInteger(ut) || ut <= 0 || ut > 255) return done(null, '对端无 ut_metadata')
          if (!(size > 0 && size <= METADATA_MAX)) return done(null, 'metadata_size 异常')
          metaId = ut
          metaSize = size
          pieces = Array.from({ length: Math.ceil(size / METADATA_PIECE) }, () => null)
          pump()
        } else if (metaId != null && extId === metaId) {
          const parsed = decodeEx(payload, 0)
          if (!parsed || typeof parsed.value !== 'object' || parsed.value === null || Array.isArray(parsed.value) || Buffer.isBuffer(parsed.value)) continue
          const dict = parsed.value as Record<string, BencodeValue>
          const piece = Number(dict.piece)
          if (dict.msg_type === 1 && Number.isInteger(piece) && piece >= 0 && piece < pieces.length) {
            if (pieces[piece]) continue
            const totalSize = Number(dict.total_size) || metaSize
            const expect = Math.min(METADATA_PIECE, totalSize - piece * METADATA_PIECE)
            const data = payload.subarray(parsed.end)
            if (data.length < expect) return done(null) // 帧长与数据不符，协议损坏
            pieces[piece] = Buffer.from(data.subarray(0, expect))
            gotCount++
            inflight.delete(piece)
            if (gotCount === pieces.length) {
              const all = Buffer.concat(pieces as Buffer[])
              done(sha1(all).equals(ih) ? all : null) // SHA1 不符=恶意/错位元数据，弃
            } else {
              pump()
            }
          } else if (dict.msg_type === 2) {
            rejectCount++
            inflight.delete(Number.isInteger(piece) ? piece : 0)
            if (rejectCount >= pieces.length) return done(null) // 全拒：该 peer 无元数据
            pump()
          }
        }
      }
    })
  })
}
