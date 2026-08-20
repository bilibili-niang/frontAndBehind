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

