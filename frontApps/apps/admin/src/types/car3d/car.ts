/**
 * 汽车模型相关类型定义
 */

/** 汽车颜色类型 */
export type CarColorType = 'metallic' | 'matte' | 'pearl' | 'carbon'

/** 汽车颜色配置 */
export interface CarColor {
  id: string
  name: string
  hex: string
  type: CarColorType
  priceModifier: number
  previewImage: string
}

/** 热点分类 */
export type HotspotCategory = 'exterior' | 'power' | 'safety' | 'tech'

/** 热点配置 */
export interface Hotspot {
  id: string
  position: [number, number, number]
  title: string
  description: string
  category: HotspotCategory
  icon: string
}

/** 车门配置 */
export interface DoorConfig {
  id: string
  label: string
  maxAngle: number
  pivotAxis: [number, number, number]
  pivotPosition: [number, number, number]
  animationDuration: number
}

/** 灯光类型 */
export type LightType = 'headlight' | 'taillight' | 'turnSignal' | 'daytime' | 'ambient' | 'welcome'

/** 灯光配置 */
export interface LightConfig {
  id: string
  label: string
  type: LightType
  defaultState: boolean
  color: string
  intensity: number
  blinkInterval?: number
}

/** 汽车尺寸参数 */
export interface CarDimensions {
  length: number
  width: number
  height: number
  wheelbase: number
  curbWeight: number
}

/** 汽车性能参数 */
export interface CarPerformance {
  engine: string
  displacement: string
  power: string
  torque: string
  acceleration: string
  topSpeed: string
  dragCoefficient: number
}

/** 电池参数（电动车） */
export interface CarBattery {
  capacity: string
  range: string
  chargeTime: string
}

/** 内饰配置 */
export interface CarInterior {
  seats: string
  audio: string
  screen: string
  assistant: string
}

/** 汽车规格参数 */
export interface CarSpecs {
  dimensions: CarDimensions
  performance: CarPerformance
  battery?: CarBattery
  interior: CarInterior
}

/** 汽车模型 */
export interface CarModel {
  id: string
  name: string
  brand: string
  series: string
  year: number
  slogan: string
  basePrice: number
  currency: string
  thumbnail: string
  modelPath: string
  modelLowPath?: string
  specs: CarSpecs
  colors: CarColor[]
  features: string[]
  hotspots: Hotspot[]
  doors: DoorConfig[]
  lights: LightConfig[]
}
