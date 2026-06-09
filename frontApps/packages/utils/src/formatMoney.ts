// 分转元
export const moneyToYuan = (value: string | number): number => {
  let numValue: number
  if (typeof value === 'string') {
    numValue = parseFloat(value)
    if (isNaN(numValue) || !isFinite(numValue)) {
      throw new Error('Invalid input: the value must be a valid number.')
    }
  } else {
    numValue = value
  }
  return numValue / 100
}
// 元转分
export const moneyToFen = (value: number) => {
  if (!value) return 0
  return Math.round(value * 100)
}
