/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

// 缺失第三方模块的类型声明（运行时由 Electron/原生模块提供）
declare module 'vconsole' {
  class VConsole {
    constructor(options?: { theme?: string })
    destroy(): void
  }
  export default VConsole
}

declare module 'typeorm' {
  // typeorm 类型由 @pkg/ui/node_modules/typeorm 或运行时提供
  // 此处仅做占位声明，避免编译报错
  export class DataSource {}
  export function getDataSource(): DataSource
  export class Entity {}
  export function PrimaryGeneratedColumn(): PropertyDecorator
  export function Column(options?: any): PropertyDecorator
  export function Index(): PropertyDecorator
  export function Like(pattern: string): string
  export function In(values: any[]): any
  export function LessThan(value: any): any
  export interface EntitySchemaOptions {}
}

declare module 'fast-glob' {
  export function sync(pattern: string | string[], options?: any): string[]
  export function glob(pattern: string | string[], options?: any): Promise<string[]>
}
