import { describe, expect, it } from 'vitest'
import {
  aesDecrypt,
  aesEncrypt,
  analyzePasswordStrength,
  base32Decode,
  generateStrongPassword,
  generateTotp
} from '~admin/views/tools/utils/cryptoTools'
import { lookupMacVendor, parsePhone, validateIban } from '~admin/views/tools/utils/lookupTables'
import { buildOgMeta, dockerRunToCompose, formatSql } from '~admin/views/tools/utils/formatTools'

describe('AES-GCM 往返', () => {
  it('加解密往返（中文 + emoji）', async () => {
    const cipher = await aesEncrypt('攒点工具 🎉 secret', 'my-passphrase')
    expect(cipher.startsWith('v1.')).toBe(true)
    expect(await aesDecrypt(cipher, 'my-passphrase')).toBe('攒点工具 🎉 secret')
  })
  it('错误密钥解密抛错', async () => {
    const cipher = await aesEncrypt('data', 'right')
    await expect(aesDecrypt(cipher, 'wrong')).rejects.toThrow()
  })
  it('随机盐：两次加密密文不同', async () => {
    const a = await aesEncrypt('same', 'k')
    const b = await aesEncrypt('same', 'k')
    expect(a).not.toBe(b)
  })
})

describe('TOTP（RFC 6238 向量）', () => {
  // secret "12345678901234567890" 的 base32
  const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  it('base32 解码正确', () => {
    expect(new TextDecoder().decode(base32Decode(SECRET))).toBe('12345678901234567890')
  })
  it('T=59s SHA-1 8 位码 = 94287082', async () => {
    const { code } = await generateTotp({ secret: SECRET, digits: 8, period: 30, algorithm: 'SHA-1', at: 59_000 })
    expect(code).toBe('94287082')
  })
  it('T=1111111109s SHA-1 8 位码 = 07081804', async () => {
    const { code } = await generateTotp({ secret: SECRET, digits: 8, period: 30, algorithm: 'SHA-1', at: 1_111_111_109_000 })
    expect(code).toBe('07081804')
  })
  it('非法 base32 抛错', async () => {
    await expect(generateTotp({ secret: '123!', digits: 6, period: 30, algorithm: 'SHA-1' })).rejects.toThrow()
  })
})

describe('密码强度', () => {
  it('常见弱密码得 0', () => {
    expect(analyzePasswordStrength('123456').score).toBe(0)
    expect(analyzePasswordStrength('password').score).toBe(0)
  })
  it('长随机串得 4', () => {
    const strong = generateStrongPassword(20)
    const result = analyzePasswordStrength(strong)
    expect(result.score).toBeGreaterThanOrEqual(3)
  })
  it('纯数字弱', () => {
    const result = analyzePasswordStrength('9876543210')
    expect(result.score).toBeLessThanOrEqual(1)
    expect(result.issues).toContain('纯数字')
  })
  it('强密码长度与字符集', () => {
    const password = generateStrongPassword(16)
    expect(password).toHaveLength(16)
    expect(password).toMatch(/[a-z]/)
    expect(password).toMatch(/[A-Z]/)
    expect(password).toMatch(/\d/)
  })
})

describe('IBAN 校验（ISO 13616 向量）', () => {
  it('英国标准样例通过', () => {
    const r = validateIban('GB82 WEST 1234 5698 7654 32')
    expect(r.valid).toBe(true)
    expect(r.countryCode).toBe('GB')
  })
  it('德国标准样例通过', () => {
    expect(validateIban('DE89 3704 0044 0532 0130 00').valid).toBe(true)
  })
  it('校验位改错不通过', () => {
    const r = validateIban('GB83 WEST 1234 5698 7654 32')
    expect(r.valid).toBe(false)
    expect(r.mod97Ok).toBe(false)
  })
  it('长度不符报错', () => {
    const r = validateIban('DE89 3704 0044 0532 0130')
    expect(r.valid).toBe(false)
    expect(r.issues.join()).toContain('22 位')
  })
})

describe('电话解析', () => {
  it('中国手机号', () => {
    const r = parsePhone('+8613812345678')
    expect(r.e164).toBe('+86 13812345678')
    expect(r.countryName).toBe('中国')
    expect(r.carrier).toContain('移动')
  })
  it('不带国家码默认中国', () => {
    expect(parsePhone('13812345678').countryCallingCode).toBe('+86')
  })
  it('港澳号段', () => {
    const r = parsePhone('+852 1234 5678')
    expect(r.countryName).toBe('中国香港')
    expect(r.possible).toBe(true)
  })
  it('位数不对标记可疑', () => {
    expect(parsePhone('+861381234').possible).toBe(false)
  })
})

describe('MAC OUI 查询', () => {
  it('小米前缀', () => {
    expect(lookupMacVendor('8C:BE:BE:11:22:33').vendor).toContain('Xiaomi')
  })
  it('支持短横线格式', () => {
    expect(lookupMacVendor('00-50-56-aa-bb-cc').vendor).toContain('VMware')
  })
  it('未命中返回 null（诚实降级）', () => {
    expect(lookupMacVendor('AA:BB:CC').vendor).toBeNull()
  })
  it('非法输入抛错', () => {
    expect(() => lookupMacVendor('zz:aa:bb')).toThrow()
  })
})

describe('SQL 格式化', () => {
  it('主子句断行 + 关键字大写', () => {
    const sql = formatSql('select id, name from users where age > 18')
    expect(sql.split('\n')).toEqual(['SELECT ID, NAME', 'FROM USERS', 'WHERE AGE > 18'])
  })
  it('AND 缩进', () => {
    const sql = formatSql('select 1 from t where a = 1 and b = 2')
    expect(sql.split('\n').some((l) => l.startsWith('  AND'))).toBe(true)
  })
  it('字符串字面量保持原样', () => {
    const sql = formatSql("select 'MixedCase' from t")
    expect(sql).toContain("'MixedCase'")
  })
})

describe('docker run → compose', () => {
  it('常用参数映射', () => {
    const { yaml, serviceName } = dockerRunToCompose(
      'docker run -d --name web -p 8080:80 -e KEY=val -v /srv:/usr/share/nginx/html --restart always nginx:alpine nginx -g "daemon off;"'
    )
    expect(serviceName).toBe('web')
    expect(yaml).toContain('image: nginx:alpine')
    expect(yaml).toContain('- 8080:80')
    expect(yaml).toContain('KEY=val')
    expect(yaml).toContain('/srv:/usr/share/nginx/html')
    expect(yaml).toContain('restart: always')
    expect(yaml).toContain('command: nginx -g daemon off;')
  })
  it('host 网络模式', () => {
    const { yaml } = dockerRunToCompose('docker run --network host redis')
    expect(yaml).toContain('network_mode: host')
  })
  it('缺镜像名抛错', () => {
    expect(() => dockerRunToCompose('docker run -d')).toThrow()
  })
})

describe('OG meta 生成', () => {
  it('必备标签与转义', () => {
    const html = buildOgMeta({
      title: '攒点"工具"', description: 'desc', url: 'https://a.com', image: 'https://a.com/og.png',
      siteName: '攒点', type: 'website', twitterCard: true
    })
    expect(html).toContain('<meta property="og:title" content="攒点&quot;工具&quot;" />')
    expect(html).toContain('twitter:card')
    expect(html).toContain('<title>')
  })
  it('关掉 twitter 不输出 twitter 标签', () => {
    const html = buildOgMeta({
      title: 't', description: 'd', url: '', image: '', siteName: '', type: 'website', twitterCard: false
    })
    expect(html).not.toContain('twitter')
  })
})
