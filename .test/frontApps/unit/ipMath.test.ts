import { describe, expect, it } from 'vitest'
import {
  calculateSubnet,
  cidrToMask,
  formatIpv4,
  generateMacAddresses,
  ipv4ToFormats,
  macToIpv6Ula,
  maskToCidr,
  parseCidrNotation,
  parseIpv4,
  rangeToCidrs
} from '~admin/views/tools/utils/ipMath'

describe('IPv4 解析与格式化', () => {
  it('192.168.1.1 → 3232235777', () => {
    expect(parseIpv4('192.168.1.1')).toBe(3232235777)
  })
  it('数字往返', () => {
    expect(formatIpv4(parseIpv4('10.0.0.255'))).toBe('10.0.0.255')
  })
  it('非法输入抛错', () => {
    expect(() => parseIpv4('256.1.1.1')).toThrow()
    expect(() => parseIpv4('1.1.1')).toThrow()
    expect(() => parseIpv4('a.b.c.d')).toThrow()
  })
})

describe('掩码', () => {
  it('/24 → 255.255.255.0', () => {
    expect(formatIpv4(cidrToMask(24))).toBe('255.255.255.0')
  })
  it('/0 → 0.0.0.0 / /32 → 255.255.255.255', () => {
    expect(cidrToMask(0)).toBe(0)
    expect(formatIpv4(cidrToMask(32))).toBe('255.255.255.255')
  })
  it('掩码 → 前缀往返', () => {
    expect(maskToCidr(parseIpv4('255.255.255.252'))).toBe(30)
  })
  it('非连续掩码抛错', () => {
    expect(() => maskToCidr(parseIpv4('255.0.255.0'))).toThrow()
  })
})

describe('子网计算', () => {
  it('192.168.1.130/25 → 网络 192.168.1.128 广播 192.168.1.255', () => {
    const info = calculateSubnet('192.168.1.130', 25)
    expect(info.network).toBe('192.168.1.128')
    expect(info.broadcast).toBe('192.168.1.255')
    expect(info.firstHost).toBe('192.168.1.129')
    expect(info.lastHost).toBe('192.168.1.254')
    expect(info.usableHosts).toBe(126)
  })
  it('/32 单地址', () => {
    const info = calculateSubnet('8.8.8.8', 32)
    expect(info.usableHosts).toBe(1)
    expect(info.network).toBe('8.8.8.8')
  })
  it('a.b.c.d/n 解析', () => {
    expect(parseCidrNotation('10.1.2.3/8')).toEqual({ ip: '10.1.2.3', cidr: 8 })
  })
})

describe('范围展开', () => {
  it('C 段整块 → 单 CIDR', () => {
    expect(rangeToCidrs('192.168.0.0', '192.168.0.255')).toEqual({ cidrs: ['192.168.0.0/24'], total: 256 })
  })
  it('非对齐范围 → 多块', () => {
    const { cidrs, total } = rangeToCidrs('192.168.0.128', '192.168.0.255')
    expect(cidrs).toEqual(['192.168.0.128/25'])
    expect(total).toBe(128)
  })
  it('跨块范围', () => {
    const { cidrs, total } = rangeToCidrs('10.0.0.0', '10.0.1.255')
    expect(cidrs).toEqual(['10.0.0.0/23'])
    expect(total).toBe(512)
  })
  it('起止倒置自动交换', () => {
    const { total } = rangeToCidrs('10.0.0.5', '10.0.0.1')
    expect(total).toBe(5)
  })
})

describe('IPv4 格式转换', () => {
  it('192.168.1.1 全格式', () => {
    const f = ipv4ToFormats('192.168.1.1')
    expect(f.decimal).toBe('3232235777')
    expect(f.hexadecimal).toBe('0xC0A80101')
    expect(f.ipv6Mapped).toBe('::ffff:192.168.1.1')
  })
})

describe('MAC 生成', () => {
  it('固定随机源 → 固定输出 + 前缀保留', () => {
    let seed = 0
    const randomByte = () => (seed = (seed + 1) % 256)
    const macs = generateMacAddresses(
      { count: 2, prefix: 'aa:bb:cc', upperCase: true, separator: '-' },
      randomByte
    )
    expect(macs[0]).toBe('AA-BB-CC-01-02-03')
    expect(macs[1]).toBe('AA-BB-CC-04-05-06')
  })
  it('非法前缀抛错', () => {
    expect(() =>
      generateMacAddresses({ count: 1, prefix: 'zz', upperCase: false, separator: ':' }, () => 0)
    ).toThrow()
  })
})

describe('MAC → IPv6 ULA', () => {
  it('EUI-64：中缝 ff:fe + U/L 位翻转', () => {
    const info = macToIpv6Ula('00:11:22:33:44:55')
    // 00 ^ 02 = 02，中缝 ff:fe
    expect(info.interfaceId).toBe('02:11:22:ff:fe:33:44:55')
    expect(info.ula).toBe('fd00::02:11:22:ff:fe:33:44:55')
  })
  it('六段校验', () => {
    expect(() => macToIpv6Ula('00:11:22:33:44')).toThrow()
  })
})
