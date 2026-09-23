/**
 * bencode 编解码（.temp/magnet-file-tree 专用，零依赖）
 *
 * decode：byte string → Buffer（保留原始字节，调用方按需 utf8 解码）；integer → number；
 *         list → any[]；dict → { [latin1Key]: any }
 * decodeEx(buf, offset)：解析 offset 处第一个值并返回结束偏移——BEP9 元数据消息是
 *         「bencoded dict + 原始分片字节」连排，必须知道 dict 到哪结束才能切出数据段。
 * decodeTopDictRanges(buf)：.torrent 顶层 dict 各键的原始字节区间——info dict 的 SHA1
 *         校验必须对原始字节做（重新编码的字节序不保证与源一致）。
 * encode(value)：dict 键按字节序排序后编码（KRPC 查询 / BEP10 扩展握手 / ut_metadata 请求）。
 */

export type BencodeValue = number | Buffer | BencodeValue[] | { [key: string]: BencodeValue }

export function decode(buf: Buffer): BencodeValue | null {
  const r = decodeEx(buf, 0)
  return r ? r.value : null
}

export function decodeEx(buf: Buffer, offset: number): { value: BencodeValue; end: number } | null {
  if (offset >= buf.length) return null
  const c = buf[offset]
  if (c === 0x69) {
    // i<int>e
    const end = buf.indexOf(0x65, offset)
    if (end < 0) return null
    return { value: Number(buf.toString('latin1', offset + 1, end)), end: end + 1 }
  }
  if (c === 0x6c) {
    // l<value>*e
    const out: BencodeValue[] = []
    let pos = offset + 1
    for (;;) {
      if (pos >= buf.length) return null
      if (buf[pos] === 0x65) return { value: out, end: pos + 1 }
      const r = decodeEx(buf, pos)
      if (!r) return null
      out.push(r.value)
      pos = r.end
    }
  }
  if (c === 0x64) {
    // d<key:value>*e
    const out: Record<string, BencodeValue> = {}
    let pos = offset + 1
    for (;;) {
      if (pos >= buf.length) return null
      if (buf[pos] === 0x65) return { value: out, end: pos + 1 }
      const k = decodeEx(buf, pos)
      if (!k || !Buffer.isBuffer(k.value)) return null
      const v = decodeEx(buf, k.end)
      if (!v) return null
      out[k.value.toString('latin1')] = v.value
      pos = v.end
    }
  }
  // byte string：<len>:<bytes>
  const colon = buf.indexOf(0x3a, offset)
  if (colon < 0) return null
  const len = Number(buf.toString('latin1', offset, colon))
  if (!Number.isFinite(len) || len < 0 || colon + 1 + len > buf.length) return null
  return { value: Buffer.from(buf.subarray(colon + 1, colon + 1 + len)), end: colon + 1 + len }
}

/** 顶层 dict 各键值的原始字节区间（.torrent info 的 SHA1 校验用） */
export function decodeTopDictRanges(buf: Buffer): {
  value: Record<string, BencodeValue>
  ranges: Record<string, [number, number]>
} | null {
  if (!buf.length || buf[0] !== 0x64) return null
  const value: Record<string, BencodeValue> = {}
  const ranges: Record<string, [number, number]> = {}
  let pos = 1
  for (;;) {
    if (pos >= buf.length) return null
    if (buf[pos] === 0x65) return { value, ranges }
    const k = decodeEx(buf, pos)
    if (!k || !Buffer.isBuffer(k.value)) return null
    const v = decodeEx(buf, k.end)
    if (!v) return null
    const key = k.value.toString('latin1')
    value[key] = v.value
    ranges[key] = [k.end, v.end]
    pos = v.end
  }
}

export function encode(value: BencodeValue): Buffer {
  if (typeof value === 'string') return encode(Buffer.from(value, 'utf8'))
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) throw new Error('bencode: 仅支持整数')
    return Buffer.from(`i${value}e`, 'latin1')
  }
  if (Buffer.isBuffer(value)) return Buffer.concat([Buffer.from(`${value.length}:`, 'latin1'), value])
  if (Array.isArray(value)) {
    return Buffer.concat([Buffer.from('l', 'latin1'), ...value.map(encode), Buffer.from('e', 'latin1')])
  }
  const keys = Object.keys(value).sort()
  const parts: Buffer[] = [Buffer.from('d', 'latin1')]
  for (const k of keys) {
    parts.push(encode(Buffer.from(k, 'latin1')))
    parts.push(encode(value[k]))
  }
  parts.push(Buffer.from('e', 'latin1'))
  return Buffer.concat(parts)
}
