import { describe, expect, it } from 'vitest'
import dayjs from 'dayjs'
import {
  calculateEta,
  calculateLife,
  calculateMortgage,
  changePercent,
  formatDuration,
  percentageOf,
  whatPercent
} from '~admin/views/tools/utils/financeCalc'

describe('房贷：等额本息', () => {
  it('100 万 30 年 3.5%（LPR）月供 ≈ 4490.45', () => {
    const s = calculateMortgage({
      commercialAmount: 100,
      fundAmount: 0,
      years: 30,
      commercialRate: 3.5,
      fundRate: 3.1,
      mode: 'equal-payment'
    })
    expect(s.firstMonthPayment).toBeCloseTo(4490.45, 0)
    expect(s.lastMonthPayment).toBe(s.firstMonthPayment)
    expect(s.months).toBe(360)
  })
  it('利率为 0 时月供 = 本金/期数', () => {
    const s = calculateMortgage({
      commercialAmount: 12,
      fundAmount: 0,
      years: 1,
      commercialRate: 0,
      fundRate: 0,
      mode: 'equal-payment'
    })
    expect(s.firstMonthPayment).toBeCloseTo(10000, 6)
  })
})

describe('房贷：等额本金', () => {
  it('首月 > 末月，总利息公式 r·P·(n+1)/2', () => {
    const s = calculateMortgage({
      commercialAmount: 100,
      fundAmount: 0,
      years: 30,
      commercialRate: 3.5,
      fundRate: 3.1,
      mode: 'equal-principal'
    })
    expect(s.firstMonthPayment).toBeGreaterThan(s.lastMonthPayment)
    expect(s.totalInterest).toBeCloseTo(((3.5 / 100 / 12) * 1000000 * 361) / 2, -1)
  })
})

describe('人生计算器', () => {
  const now = dayjs('2026-09-16 12:00:00')
  it('已活天数与进度', () => {
    const stats = calculateLife('1998-06-15', 78, 'male', now)
    expect(stats.livedDays).toBe(now.diff(dayjs('1998-06-15'), 'day'))
    expect(stats.progressPercent).toBeGreaterThan(0)
    expect(stats.progressPercent).toBeLessThan(100)
  })
  it('退休：男 63 岁', () => {
    const stats = calculateLife('1998-06-15', 78, 'male', now)
    expect(stats.retireDate).toBe('2061-06-15')
  })
  it('未来生日抛错', () => {
    expect(() => calculateLife('2999-01-01', 78, 'male', now)).toThrow()
  })
})

describe('ETA', () => {
  it('3 任务 90 分钟，共 10 任务', () => {
    const r = calculateEta({ doneCount: 3, spentMinutes: 90, totalCount: 10 }, dayjs('2026-09-16 09:00:00'))
    expect(r.perTaskMinutes).toBe(30)
    expect(r.remainMinutes).toBe(210)
    expect(r.etaTime).toBe('2026-09-16 12:30')
    expect(r.remainHuman).toBe('3 小时 30 分钟')
  })
  it('已完成 > 总数抛错', () => {
    expect(() => calculateEta({ doneCount: 5, spentMinutes: 10, totalCount: 3 })).toThrow()
  })
})

describe('百分比与时长格式化', () => {
  it('200 的 15% = 30', () => {
    expect(percentageOf(200, 15)).toBe(30)
  })
  it('30 是 200 的 15%', () => {
    expect(whatPercent(30, 200)).toBe(15)
  })
  it('增降幅：100 → 80 为 -20%', () => {
    expect(changePercent(100, 80)).toBe(-20)
  })
  it('时长格式化', () => {
    expect(formatDuration(135)).toBe('2 小时 15 分钟')
    expect(formatDuration(1441)).toBe('1 天 1 分钟')
    expect(formatDuration(0)).toBe('0 分钟')
  })
})
