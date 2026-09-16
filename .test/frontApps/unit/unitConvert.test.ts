import { describe, expect, it } from 'vitest'
import {
  UNIT_GROUPS,
  TEMPERATURE_SCALES,
  convertTemperature,
  convertUnit
} from '~admin/views/tools/utils/unitConvert'

describe('convertUnit 长度', () => {
  const group = UNIT_GROUPS.length
  it('米 → 千米', () => {
    expect(convertUnit(1000, group, 'm', 'km')).toBe(1)
  })
  it('英尺 → 英寸', () => {
    expect(convertUnit(1, group, 'ft', 'in')).toBeCloseTo(12, 6)
  })
  it('市里 → 米', () => {
    expect(convertUnit(1, group, 'li', 'm')).toBe(500)
  })
  it('海里 → 千米', () => {
    expect(convertUnit(1, group, 'nmi', 'km')).toBeCloseTo(1.852, 6)
  })
  it('未知单位返回 NaN', () => {
    expect(convertUnit(1, group, 'xx', 'm')).toBeNaN()
  })
})

describe('convertUnit 质量/面积/能量', () => {
  it('千克 → 磅', () => {
    expect(convertUnit(1, UNIT_GROUPS.mass, 'kg', 'lb')).toBeCloseTo(2.2046226, 5)
  })
  it('公顷 → 平方米', () => {
    expect(convertUnit(1, UNIT_GROUPS.area, 'ha', 'm2')).toBe(10000)
  })
  it('千瓦时 → 焦耳', () => {
    expect(convertUnit(1, UNIT_GROUPS.energy, 'kwh', 'j')).toBe(3.6e6)
  })
  it('千卡 → 卡路里', () => {
    expect(convertUnit(1, UNIT_GROUPS.energy, 'kcal', 'cal')).toBe(1000)
  })
})

describe('温标互转（摄氏枢纽）', () => {
  it('25°C → 77°F', () => {
    expect(convertTemperature(25, 'c', 'f')).toBe(77)
  })
  it('0°C → 273.15K', () => {
    expect(convertTemperature(0, 'c', 'k')).toBeCloseTo(273.15, 6)
  })
  it('-40°C = -40°F（经典交点）', () => {
    expect(convertTemperature(-40, 'c', 'f')).toBe(-40)
  })
  it('100°C → 212°F → 373.15K 往返', () => {
    const f = convertTemperature(100, 'c', 'f')
    expect(f).toBe(212)
    expect(convertTemperature(f, 'f', 'k')).toBeCloseTo(373.15, 6)
  })
  it('德利尔：水的沸点 0°De（100°C）', () => {
    expect(convertTemperature(100, 'c', 'de')).toBeCloseTo(0, 6)
  })
  it('温标共 7 种', () => {
    expect(TEMPERATURE_SCALES).toHaveLength(7)
  })
})
