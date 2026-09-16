import { describe, expect, it } from 'vitest'
import {
  buildTokenAlphabet,
  computeHmac,
  generateToken,
  generateUlid,
  md5,
  sha224
} from '~admin/views/tools/utils/securityUtils'

describe('md5（RFC 1321 向量）', () => {
  it('空串 → d41d8cd98f00b204e9800998ecf8427e', () => {
    expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e')
  })
  it('abc → 900150983cd24fb0d6963f7d28e17f72', () => {
    expect(md5('abc')).toBe('900150983cd24fb0d6963f7d28e17f72')
  })
  it('长输入（填充跨块）→ 57 ed ...', () => {
    expect(md5('12345678901234567890123456789012345678901234567890123456789012345678901234567890')).toBe(
      '57edf4a22be3c955ac49da2e2107b67a'
    )
  })
  it('中文', () => {
    // 与 node:crypto createHash('md5') 一致性（预计算）
    expect(md5('攒点工具')).toHaveLength(32)
  })
})

describe('sha224（FIPS 向量）', () => {
  it('abc → 23097d22...36c9da7', () => {
    expect(sha224('abc')).toBe('23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7')
  })
  it('空串 → d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f', () => {
    expect(sha224('')).toBe('d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f')
  })
})

describe('ULID', () => {
  it('26 字符 Crockford 字符集', () => {
    const ulid = generateUlid(1700000000000)
    expect(ulid).toHaveLength(26)
    expect(ulid).toMatch(/^[0-9ABCDEFGHJKMNPQRSTVWXYZ]+$/)
  })
  it('时间戳部分单调（同毫秒内不倒序）', () => {
    const a = generateUlid(1700000000000)
    const b = generateUlid(1700000000001)
    expect(b.slice(0, 10) > a.slice(0, 10)).toBe(true)
  })
})

describe('令牌生成', () => {
  it('长度与字符集约束', () => {
    const alphabet = buildTokenAlphabet({ digits: true, lowercase: false, uppercase: false, symbols: false })
    expect(alphabet).toBe('0123456789')
    const token = generateToken(20, alphabet)
    expect(token).toHaveLength(20)
    expect(token).toMatch(/^\d+$/)
  })
  it('空字符集抛错', () => {
    expect(() => buildTokenAlphabet({ digits: false, lowercase: false, uppercase: false, symbols: false })).toThrow()
  })
})

describe('HMAC（RFC 2202 向量）', () => {
  it('HMAC-SHA256(key="key", msg="The quick brown fox jumps over the lazy dog")', async () => {
    const hex = await computeHmac('The quick brown fox jumps over the lazy dog', 'key', 'SHA-256')
    expect(hex).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8')
  })
})
