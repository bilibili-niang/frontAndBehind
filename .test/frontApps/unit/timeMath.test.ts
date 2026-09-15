import { describe, expect, it } from 'vitest'
import {
  buildRelativeLabel,
  computeDiff,
  computeOffset,
  dayjs,
  formatDateTime,
  MAX_RANGE_DAYS,
  OFFSET_LIMITS
} from '~admin/views/tools/time-calculator/utils/timeMath'

const d = (s: string) => dayjs(s.replace(' ', 'T'))

describe('时间计算器内核 · 间隔分解', () => {
  it('参考站样例口径：09-08 23:34:11 → 10-08 23:34:10 = 29 天 23 时 59 分 59 秒', () => {
    // 参考站显示同值系其默认开始时间带毫秒；整秒口径下用 -1s 起点复现相同数值
    const r = computeDiff(d('2026-09-08 23:34:11'), d('2026-10-08 23:34:10'), 'weekday')
    expect(r.breakdown).toEqual({ days: 29, hours: 23, minutes: 59, seconds: 59 })
    expect(r.totalHours).toBe(719)
    expect(r.totalMinutes).toBe(43199)
    expect(r.totalSeconds).toBe(2591999)
    expect(r.swapped).toBe(false)
  })

  it('整秒整日：09-08 → 10-08 同时刻 = 精确 30 天', () => {
    const r = computeDiff(d('2026-09-08 23:34:10'), d('2026-10-08 23:34:10'), 'weekday')
    expect(r.breakdown).toEqual({ days: 30, hours: 0, minutes: 0, seconds: 0 })
  })

  it('跨日不足一天：23:34:10 → 次日 00:34:10 = 1 小时', () => {
    const r = computeDiff(d('2026-09-15 23:34:10'), d('2026-09-16 00:34:10'), 'weekday')
    expect(r.breakdown).toEqual({ days: 0, hours: 1, minutes: 0, seconds: 0 })
  })

  it('同一时刻间隔为 0', () => {
    const r = computeDiff(d('2026-09-15 12:00:00'), d('2026-09-15 12:00:00'), 'weekday')
    expect(r.totalSeconds).toBe(0)
    expect(r.breakdown).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 })
  })

  it('倒置区间自动交换并打标记（FR-B7）', () => {
    const r = computeDiff(d('2026-10-08 00:00:00'), d('2026-09-01 00:00:00'), 'weekday')
    expect(r.swapped).toBe(true)
    expect(r.totalSeconds).toBeGreaterThan(0)
  })

  it('闰日参与计算：2024-02-28 → 2024-03-01 = 2 天', () => {
    const r = computeDiff(d('2024-02-28 00:00:00'), d('2024-03-01 00:00:00'), 'weekday')
    expect(r.stats.totalDays).toBe(3)
    expect(r.totalSeconds).toBe(2 * 86400)
  })
})

describe('时间计算器内核 · 区间统计', () => {
  it('参考站实测样例：31 总天数 / 23 工作日 / 8 周末 / 5 自然周（纯星期口径）', () => {
    const r = computeDiff(d('2026-09-08 23:34:10'), d('2026-10-08 23:34:10'), 'weekday')
    expect(r.stats).toEqual({ totalDays: 31, workdays: 23, weekendDays: 8, weeks: 5 })
  })

  it('总天数含首尾：同日 = 1 天', () => {
    const r = computeDiff(d('2026-09-15 08:00:00'), d('2026-09-15 23:00:00'), 'weekday')
    expect(r.stats.totalDays).toBe(1)
  })

  it('调休口径：2026-09-21(一)→09-27(日) 工作日 4（中秋 9-25 周五为休）', () => {
    const r = computeDiff(d('2026-09-21 00:00:00'), d('2026-09-27 23:59:59'), 'tiaoxiu')
    expect(r.stats.totalDays).toBe(7)
    expect(r.stats.weekendDays).toBe(2)
    expect(r.stats.workdays).toBe(4)
  })

  it('纯星期口径：同区间工作日 5（9-25 周五计工作日）', () => {
    const r = computeDiff(d('2026-09-21 00:00:00'), d('2026-09-27 23:59:59'), 'weekday')
    expect(r.stats.workdays).toBe(5)
  })

  it('调休口径补班日计工作日：2026-09-19(六)为中秋补班', () => {
    const r = computeDiff(d('2026-09-19 00:00:00'), d('2026-09-20 23:59:59'), 'tiaoxiu')
    // 周六 9-19 补班（工作日），周日 9-20 休
    expect(r.stats.workdays).toBe(1)
    expect(r.stats.weekendDays).toBe(2)
  })

  it('节假日清单：09-08→10-08 命中中秋 3 天 + 国庆 8 天（真实连休口径）', () => {
    const r = computeDiff(d('2026-09-08 00:00:00'), d('2026-10-08 00:00:00'), 'weekday')
    expect(r.holidays.length).toBe(11)
    expect(r.holidays[0]).toEqual({ name: '中秋节', date: '2026-09-25', weekday: '星期五' })
    expect(r.holidays.filter((h) => h.name === '国庆节').length).toBe(8)
  })

  it('无节假日区间给出空清单', () => {
    const r = computeDiff(d('2026-06-01 00:00:00'), d('2026-06-10 00:00:00'), 'weekday')
    expect(r.holidays).toEqual([])
  })

  it('未收录年份报告（FR-D6）', () => {
    const r = computeDiff(d('2025-12-01 00:00:00'), d('2027-01-31 00:00:00'), 'weekday')
    expect(r.missingYears).toEqual([2027])
  })

  it('跨度超上限只给间隔、不给统计遍历', () => {
    const r = computeDiff(d('2000-01-01 00:00:00'), d('2100-06-01 00:00:00'), 'weekday')
    expect(r.tooLarge).toBe(true)
    expect(r.stats.workdays).toBe(0)
    expect(MAX_RANGE_DAYS).toBe(36500)
  })
})

describe('时间计算器内核 · 时间加减', () => {
  it('参考站实测样例：2026-09-15 23:34:10 + 1 小时 → 2026-09-16 00:34:10', () => {
    const r = computeOffset(d('2026-09-15 23:34:10'), 'add', 1, 'hour')
    expect(formatDateTime(r.result)).toBe('2026-09-16 00:34:10')
  })

  it('减 30 分钟跨到前一日', () => {
    const r = computeOffset(d('2026-09-15 00:10:00'), 'sub', 30, 'minute')
    expect(formatDateTime(r.result)).toBe('2026-09-14 23:40:00')
  })

  it('加 3 周跨月', () => {
    const r = computeOffset(d('2026-09-15 12:00:00'), 'add', 3, 'week')
    expect(formatDateTime(r.result)).toBe('2026-10-06 12:00:00')
  })

  it('月末加 1 天进位到下月', () => {
    const r = computeOffset(d('2026-01-31 10:00:00'), 'add', 1, 'day')
    expect(formatDateTime(r.result)).toBe('2026-02-01 10:00:00')
  })

  it('跨年：2026-12-31 + 1 天 → 2027-01-01', () => {
    const r = computeOffset(d('2026-12-31 08:00:00'), 'add', 1, 'day')
    expect(formatDateTime(r.result)).toBe('2027-01-01 08:00:00')
  })

  it('数量超上限按单位钳制（Q3 分档）', () => {
    expect(OFFSET_LIMITS.second).toBe(1e9)
    expect(OFFSET_LIMITS.week).toBe(1e4)
    const r = computeOffset(d('2026-09-15 00:00:00'), 'add', 1e12, 'second')
    // 1e12 被钳到 1e9 秒 ≈ 31.7 年，结果仍在 2058 年内
    expect(r.result.year()).toBeLessThan(2060)
  })

  it('非法数量归零（结果不变）', () => {
    const base = d('2026-09-15 00:00:00')
    const r = computeOffset(base, 'add', Number.NaN, 'hour')
    expect(r.result.isSame(base)).toBe(true)
  })
})

describe('时间计算器内核 · 相对描述（FR-C7）', () => {
  it('未来周数', () => {
    const label = buildRelativeLabel(d('2026-10-06 12:00:00'), d('2026-09-15 12:00:00'))
    expect(label).toContain('周后')
    expect(label).toContain('星期二')
  })

  it('过去分钟', () => {
    const label = buildRelativeLabel(d('2026-09-15 10:00:00'), d('2026-09-15 12:00:00'))
    expect(label).toContain('前')
  })

  it('零间隔', () => {
    const label = buildRelativeLabel(d('2026-09-15 12:00:00'), d('2026-09-15 12:00:00'))
    expect(label).toContain('就是现在')
  })
})

describe('格式化', () => {
  it('formatDateTime 统一 YYYY-MM-DD HH:mm:ss', () => {
    expect(formatDateTime(d('2026-09-16 08:05:09'))).toBe('2026-09-16 08:05:09')
  })
})
