/// <reference types="vite/client" />

import { VNodeProps } from 'vue'

declare module 'vue' {
  interface HTMLAttributes {
    // 拓展 disabled 属性
    disabled?: boolean
  }
}

// Vite 环境变量 + 资源模块声明
/// <reference types="vite/client" />

// 静态资源模块声明（让 .svg/.png/.jpg/.gif/.webp/.json 等资源可被 import）
declare module '*.svg' {
  const content: string
  export default content
}
declare module '*.png' {
  const content: string
  export default content
}
declare module '*.jpg' {
  const content: string
  export default content
}
declare module '*.jpeg' {
  const content: string
  export default content
}
declare module '*.gif' {
  const content: string
  export default content
}
declare module '*.webp' {
  const content: string
  export default content
}
declare module '*.json' {
  const content: Record<string, any>
  export default content
}
declare module '*.css' {
  const content: string
  export default content
}
declare module '*.scss' {
  const content: Record<string, string>
  export default content
}

// 腾讯地图 GL JS SDK 全局对象类型（异步加载，无 npm 类型）
// 文档：https://lbs.qq.com/webApi/javascriptV2/jsGuide/jsOverview
// 修复历史：原本在 map.ts 等地方用 typeof TMap 会触发 TS2552（找不到名称 TMap）
interface TMap {
  Map: new (container: HTMLElement, options: TMap.MapOptions) => TMap.MapInstance
}

declare namespace TMap {
  interface MapOptions {
    center: TMap.LngLat
    zoom?: number
    pitch?: number
    rotation?: number
    viewMode?: '2D' | '3D'
    showControl?: boolean
    [key: string]: unknown
  }
  interface LngLat {
    lat: number
    lng: number
  }
  interface MapInstance {
    setCenter: (center: LngLat) => void
    setZoom: (zoom: number) => void
    getCenter: () => LngLat
    getZoom: () => number
    on: (event: string, handler: (...args: unknown[]) => void) => void
    off: (event: string, handler: (...args: unknown[]) => void) => void
    destroy: () => void
    [key: string]: unknown
  }
}

