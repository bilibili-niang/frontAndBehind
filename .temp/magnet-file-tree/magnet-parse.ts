/**
 * magnet / ed2k 链接解析（零依赖）
 *
 * magnet:?xt=urn:btih:<40位hex | 32位base32>&dn=<发布名>&tr=<tracker>&xl=<总字节>
 * ed2k://|file|<URL编码文件名>|<字节大小>|<hash>|/（文件名与大小内嵌在链接里，建树无需联网）
 */

export interface ParsedMagnet {
  infohashHex: string | null
  displayName: string
  /** dn 文件总大小提示（xl 参数），仅日志参考 */
  xl: number | null
  trackers: string[]
}

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** RFC4648 base32 → hex；磁力 btih 有 32 字符 base32 变体（同为 160bit） */
export function base32ToHex(s: string): string | null {
  if (!/^[a-z2-7]+$/i.test(s) || s.length % 8 !== 0) return null
  let bits = 0
  let acc = 0
  const out: number[] = []
  for (const ch of s.toUpperCase()) {
    acc = (acc << 5) | B32_ALPHABET.indexOf(ch)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      out.push((acc >> bits) & 0xff)
    }
  }
  return Buffer.from(out).toString('hex')
}

export function parseMagnet(url: string): ParsedMagnet {
  const out: ParsedMagnet = { infohashHex: null, displayName: '', xl: null, trackers: [] }
  const qi = url.indexOf('?')
  if (qi < 0) return out
  for (const kv of url.slice(qi + 1).split('&')) {
    const eq = kv.indexOf('=')
    if (eq <= 0) continue
    const key = kv.slice(0, eq).toLowerCase()
    let val = kv.slice(eq + 1)
    try {
      val = decodeURIComponent(val.replace(/\+/g, ' '))
    } catch {
      /* 编码残缺原样使用 */
    }
    if (key === 'xt' && !out.infohashHex) {
      const hex = val.match(/^urn:btih:([0-9a-fA-F]{40})$/)
      if (hex) out.infohashHex = hex[1].toLowerCase()
      else {
        const b32 = val.match(/^urn:btih:([A-Za-z2-7]{32})$/)
        if (b32) out.infohashHex = base32ToHex(b32[1])
      }
    } else if (key === 'dn' && !out.displayName) {
      out.displayName = val
    } else if (key === 'xl' && out.xl == null) {
      const n = Number(val)
      if (Number.isFinite(n) && n > 0) out.xl = n
    } else if (key === 'tr' && val) {
      out.trackers.push(val)
    }
  }
  return out
}

export interface ParsedEd2k {
  name: string
  size: number
}

export function parseEd2k(url: string): ParsedEd2k | null {
  // ed2k://|file|<name>|<size>|<hash>|/…
  const parts = url.split('|')
  if (parts.length < 5 || parts[1] !== 'file') return null
  const size = Number(parts[3])
  if (!Number.isFinite(size) || size <= 0) return null
  let name = parts[2]
  try {
    name = decodeURIComponent(name)
  } catch {
    /* 编码残缺原样使用 */
  }
  if (!name) return null
  return { name, size }
}
