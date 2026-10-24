import { describe, expect, it } from 'vitest'
import { dirNameOf, formatFileSize, formatLastOpened } from '@/utils/format'

describe('formatFileSize', () => {
  it('B / KB / MB / GB 进制', () => {
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
    expect(formatFileSize(2.5 * 1024 ** 3)).toBe('2.5 GB')
  })

  it('大数保留整数位', () => {
    expect(formatFileSize(150 * 1024)).toBe('150 KB')
  })

  it('非法输入按 0 处理', () => {
    expect(formatFileSize(-5)).toBe('0 B')
    expect(formatFileSize(NaN)).toBe('0 B')
  })
})

describe('formatLastOpened', () => {
  const now = new Date('2026-10-24T15:00:00').getTime()

  it('今天显示时刻', () => {
    const t = new Date('2026-10-24T09:05:00').getTime()
    expect(formatLastOpened(t, now)).toBe('今天 09:05')
  })

  it('今年显示月日 + 时刻', () => {
    const t = new Date('2026-10-01T08:30:00').getTime()
    expect(formatLastOpened(t, now)).toBe('10月1日 08:30')
  })

  it('往年带年份', () => {
    const t = new Date('2025-01-03T22:10:00').getTime()
    expect(formatLastOpened(t, now)).toBe('2025年1月3日 22:10')
  })
})

describe('dirNameOf', () => {
  it('Windows 与 Unix 分隔符', () => {
    expect(dirNameOf('C:\\logs\\app\\a.log')).toBe('C:\\logs\\app')
    expect(dirNameOf('/var/log/a.log')).toBe('/var/log')
  })

  it('无分隔符返回自身路径前缀不变', () => {
    expect(dirNameOf('a.log')).toBe('a.log')
  })
})
