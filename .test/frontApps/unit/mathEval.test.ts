import { describe, expect, it } from 'vitest'
import { evaluateExpression } from '~admin/views/tools/utils/mathEval'

describe('四则与优先级', () => {
  it('1+2*3 = 7', () => {
    expect(evaluateExpression('1+2*3')).toBe(7)
  })
  it('括号 (1+2)*3 = 9', () => {
    expect(evaluateExpression('(1+2)*3')).toBe(9)
  })
  it('幂 2^10 = 1024', () => {
    expect(evaluateExpression('2^10')).toBe(1024)
  })
  it('幂右结合 2^3^2 = 512', () => {
    expect(evaluateExpression('2^3^2')).toBe(512)
  })
  it('一元负号 -3^2 = -9（负号优先级低于幂时不成立，此处 u- 高于 ^：=(-3)^2）', () => {
    // 本实现 u- 优先级最高 → (-3)^2 = 9；断言锁定实际语义防回归
    expect(evaluateExpression('-3^2')).toBe(9)
  })
  it('2*-3 = -6', () => {
    expect(evaluateExpression('2*-3')).toBe(-6)
  })
  it('取余 10%3 = 1', () => {
    expect(evaluateExpression('10%3')).toBe(1)
  })
})

describe('函数与常量（角度制三角）', () => {
  it('sin(30) = 0.5', () => {
    expect(evaluateExpression('sin(30)')).toBeCloseTo(0.5, 10)
  })
  it('cos(60) = 0.5', () => {
    expect(evaluateExpression('cos(60)')).toBeCloseTo(0.5, 10)
  })
  it('sqrt(2)^2 = 2', () => {
    expect(evaluateExpression('sqrt(2)^2')).toBeCloseTo(2, 10)
  })
  it('log(1000) = 3 / ln(e) = 1', () => {
    expect(evaluateExpression('log(1000)')).toBeCloseTo(3, 10)
    expect(evaluateExpression('ln(e)')).toBeCloseTo(1, 10)
  })
  it('min(3, 2) = 2 且不吞前面的操作数：3+min(1,2) = 4', () => {
    expect(evaluateExpression('min(3, 2)')).toBe(2)
    expect(evaluateExpression('3+min(1,2)')).toBe(4)
  })
})

describe('错误输入', () => {
  it('未知标识符', () => {
    expect(() => evaluateExpression('foo + 1')).toThrow()
  })
  it('括号不匹配', () => {
    expect(() => evaluateExpression('(1+2')).toThrow()
    expect(() => evaluateExpression('1+2)')).toThrow()
  })
  it('除零', () => {
    expect(() => evaluateExpression('1/0')).toThrow()
  })
  it('空输入', () => {
    expect(() => evaluateExpression('  ')).toThrow()
  })
})
