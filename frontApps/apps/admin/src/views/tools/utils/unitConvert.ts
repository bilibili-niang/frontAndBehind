// 单位换算内核（W2 转换器家族共用，纯函数）
// 设计：每个单位组定一个基准单位，各单位持「到基准的系数」，换算 = value * fromFactor / toFactor

export interface UnitDef {
  key: string
  /** 显示名（含符号） */
  name: string
  /** 1 该单位 = factor 个基准单位 */
  factor: number
}

export interface UnitGroup {
  /** 组标识（页面传参用） */
  key: 'length' | 'mass' | 'area' | 'energy'
  title: string
  /** 基准单位名（注释用） */
  baseLabel: string
  units: UnitDef[]
}

export const UNIT_GROUPS: Record<UnitGroup['key'], UnitGroup> = {
  length: {
    key: 'length',
    title: '长度',
    baseLabel: '米',
    units: [
      { key: 'nm', name: '纳米 (nm)', factor: 1e-9 },
      { key: 'um', name: '微米 (μm)', factor: 1e-6 },
      { key: 'mm', name: '毫米 (mm)', factor: 1e-3 },
      { key: 'cm', name: '厘米 (cm)', factor: 1e-2 },
      { key: 'dm', name: '分米 (dm)', factor: 0.1 },
      { key: 'm', name: '米 (m)', factor: 1 },
      { key: 'km', name: '千米 (km)', factor: 1000 },
      { key: 'in', name: '英寸 (in)', factor: 0.0254 },
      { key: 'ft', name: '英尺 (ft)', factor: 0.3048 },
      { key: 'yd', name: '码 (yd)', factor: 0.9144 },
      { key: 'mi', name: '英里 (mi)', factor: 1609.344 },
      { key: 'nmi', name: '海里 (nmi)', factor: 1852 },
      { key: 'li', name: '市里', factor: 500 },
      { key: 'zhang', name: '市丈', factor: 10 / 3 },
      { key: 'chi', name: '市尺', factor: 1 / 3 },
      { key: 'cun', name: '市寸', factor: 1 / 30 }
    ]
  },
  mass: {
    key: 'mass',
    title: '质量',
    baseLabel: '千克',
    units: [
      { key: 'mg', name: '毫克 (mg)', factor: 1e-6 },
      { key: 'g', name: '克 (g)', factor: 1e-3 },
      { key: 'kg', name: '千克 (kg)', factor: 1 },
      { key: 't', name: '吨 (t)', factor: 1000 },
      { key: 'oz', name: '盎司 (oz)', factor: 0.028349523125 },
      { key: 'lb', name: '磅 (lb)', factor: 0.45359237 },
      { key: 'jin', name: '市斤', factor: 0.5 },
      { key: 'liang', name: '市两', factor: 0.05 },
      { key: 'qian', name: '市钱', factor: 0.005 },
      { key: 'ct', name: '克拉 (ct)', factor: 0.0002 }
    ]
  },
  area: {
    key: 'area',
    title: '面积',
    baseLabel: '平方米',
    units: [
      { key: 'mm2', name: '平方毫米 (mm²)', factor: 1e-6 },
      { key: 'cm2', name: '平方厘米 (cm²)', factor: 1e-4 },
      { key: 'm2', name: '平方米 (m²)', factor: 1 },
      { key: 'ha', name: '公顷 (ha)', factor: 10000 },
      { key: 'km2', name: '平方千米 (km²)', factor: 1e6 },
      { key: 'in2', name: '平方英寸 (in²)', factor: 0.00064516 },
      { key: 'ft2', name: '平方英尺 (ft²)', factor: 0.09290304 },
      { key: 'mu', name: '市亩', factor: 2000 / 3 },
      { key: 'acre', name: '英亩 (acre)', factor: 4046.8564224 }
    ]
  },
  energy: {
    key: 'energy',
    title: '能量',
    baseLabel: '焦耳',
    units: [
      { key: 'j', name: '焦耳 (J)', factor: 1 },
      { key: 'kj', name: '千焦 (kJ)', factor: 1000 },
      { key: 'cal', name: '卡路里 (cal)', factor: 4.184 },
      { key: 'kcal', name: '千卡/大卡 (kcal)', factor: 4184 },
      { key: 'wh', name: '瓦时 (Wh)', factor: 3600 },
      { key: 'kwh', name: '千瓦时 (kWh)', factor: 3.6e6 },
      { key: 'btu', name: '英热单位 (BTU)', factor: 1055.05585262 },
      { key: 'ftlb', name: '英尺磅 (ft·lb)', factor: 1.3558179483314004 }
    ]
  }
}

/** 组内单位换算（纯函数） */
export function convertUnit(value: number, group: UnitGroup, fromKey: string, toKey: string): number {
  const from = group.units.find((u) => u.key === fromKey)
  const to = group.units.find((u) => u.key === toKey)
  if (!from || !to) return NaN
  return (value * from.factor) / to.factor
}

// —— 温标换算（非线性，独立处理；摄氏为枢纽）——

export interface TemperatureScale {
  key: string
  name: string
  /** 摄氏 → 该温标 */
  fromCelsius: (c: number) => number
  /** 该温标 → 摄氏 */
  toCelsius: (v: number) => number
}

export const TEMPERATURE_SCALES: TemperatureScale[] = [
  { key: 'c', name: '摄氏度 (°C)', fromCelsius: (c) => c, toCelsius: (v) => v },
  { key: 'f', name: '华氏度 (°F)', fromCelsius: (c) => c * 1.8 + 32, toCelsius: (v) => (v - 32) / 1.8 },
  { key: 'k', name: '开尔文 (K)', fromCelsius: (c) => c + 273.15, toCelsius: (v) => v - 273.15 },
  { key: 'r', name: '兰金度 (°R)', fromCelsius: (c) => (c + 273.15) * 1.8, toCelsius: (v) => v / 1.8 - 273.15 },
  { key: 'de', name: '德利尔 (°De)', fromCelsius: (c) => (100 - c) * 1.5, toCelsius: (v) => 100 - v / 1.5 },
  { key: 'n', name: '牛顿度 (°N)', fromCelsius: (c) => c * 33 / 100, toCelsius: (v) => v * 100 / 33 },
  { key: 're', name: '列氏度 (°Ré)', fromCelsius: (c) => c * 1.25, toCelsius: (v) => v / 1.25 }
]

/** 温标互转（经摄氏枢纽） */
export function convertTemperature(value: number, fromKey: string, toKey: string): number {
  const from = TEMPERATURE_SCALES.find((s) => s.key === fromKey)
  const to = TEMPERATURE_SCALES.find((s) => s.key === toKey)
  if (!from || !to) return NaN
  return to.fromCelsius(from.toCelsius(value))
}
