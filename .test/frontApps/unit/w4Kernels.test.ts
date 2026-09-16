import { describe, expect, it } from 'vitest'
import { buildVCardPayload, buildWifiPayload } from '~admin/views/tools/utils/qrPayloads'
import { parseUserAgent } from '~admin/views/tools/utils/uaParser'
import { computeBenchmark, type BenchSample } from '~admin/views/tools/utils/benchmarkStats'
import { buildSvgPlaceholder, svgToDataUrl } from '~admin/views/tools/utils/svgPlaceholder'

describe('WiFi 二维码 payload', () => {
  it('WPA 标准格式', () => {
    expect(buildWifiPayload({ ssid: 'home', password: '12345678', encryption: 'WPA', hidden: false })).toBe(
      'WIFI:T:WPA;S:home;P:12345678;;'
    )
  })
  it('特殊字符转义', () => {
    expect(buildWifiPayload({ ssid: 'a;b', password: 'c:d', encryption: 'WPA', hidden: false })).toBe(
      'WIFI:T:WPA;S:a\\;b;P:c\\:d;;'
    )
  })
  it('无密码模式不含 P 字段', () => {
    expect(buildWifiPayload({ ssid: 'free', password: '', encryption: 'nopass', hidden: true })).toBe(
      'WIFI:T:nopass;S:free;H:true;;'
    )
  })
  it('空 SSID 抛错', () => {
    expect(() => buildWifiPayload({ ssid: ' ', password: 'x', encryption: 'WPA', hidden: false })).toThrow()
  })
  it('vCard 含必要字段', () => {
    expect(buildVCardPayload({ name: '张三', phone: '13800000000' })).toContain('FN:张三')
    expect(buildVCardPayload({ name: '张三', phone: '13800000000' })).toContain('BEGIN:VCARD')
  })
})

describe('UA 解析', () => {
  it('Windows Chrome', () => {
    const info = parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')
    expect(info.browser).toBe('Chrome')
    expect(info.engine).toBe('Blink')
    expect(info.os).toBe('Windows')
    expect(info.deviceType).toBe('桌面')
  })
  it('Windows Edge（优先于 Chrome）', () => {
    const info = parseUserAgent('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 Edg/126.0.0.0')
    expect(info.browser).toBe('Edge')
  })
  it('macOS Safari', () => {
    const info = parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15')
    expect(info.browser).toBe('Safari')
    expect(info.os).toBe('macOS')
  })
  it('iPhone（手机）', () => {
    const info = parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1')
    expect(info.deviceType).toBe('手机')
    expect(info.os).toBe('iOS')
    expect(info.osVersion).toBe('17.4')
  })
  it('Android 手机', () => {
    const info = parseUserAgent('Mozilla/5.0 (Linux; Android 14; Mi 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36')
    expect(info.deviceType).toBe('手机')
    expect(info.os).toBe('Android')
  })
  it('Firefox', () => {
    const info = parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0')
    expect(info.browser).toBe('Firefox')
    expect(info.engine).toBe('Gecko')
  })
})

describe('benchmark 统计', () => {
  const samples: BenchSample[] = [
    { group: 'A', values: [10, 12, 14] },
    { group: 'B', values: [20, 22] }
  ]
  it('均值与排序（快者在前）', () => {
    const stats = computeBenchmark(samples)
    expect(stats[0].group).toBe('A')
    expect(stats[0].mean).toBe(12)
    expect(stats[1].relative).toBe(1.75) // B 均值 21 / A 均值 12
  })
  it('中位数与标准差', () => {
    const stats = computeBenchmark(samples)
    expect(stats[0].median).toBe(12)
    expect(stats[0].stddev).toBeCloseTo(1.633, 2)
  })
  it('空组被过滤', () => {
    expect(computeBenchmark([{ group: '', values: [1] }, { group: 'x', values: [] }])).toEqual([])
  })
})

describe('SVG 占位图', () => {
  it('尺寸与文字', () => {
    const svg = buildSvgPlaceholder({ width: 300, height: 200, text: '测试', bgColor: '#eee', textColor: '#333' })
    expect(svg).toContain('width="300"')
    expect(svg).toContain('height="200"')
    expect(svg).toContain('测试')
  })
  it('文字 XSS 转义', () => {
    const svg = buildSvgPlaceholder({ width: 100, height: 100, text: '<script>', bgColor: '#fff', textColor: '#000' })
    expect(svg).not.toContain('<script>')
  })
  it('Data URL 前缀', () => {
    expect(svgToDataUrl('<svg/>')).toMatch(/^data:image\/svg\+xml;base64,/)
  })
  it('极端尺寸被钳制', () => {
    const svg = buildSvgPlaceholder({ width: 99999, height: 0, bgColor: '#fff', textColor: '#000' })
    expect(svg).toContain('width="8000"')
    expect(svg).toContain('height="1"')
  })
})
