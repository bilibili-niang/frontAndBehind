// @ts-nocheck - 临时方案：@pkgjsf 模块未找到（1 处 TS2307 报错），统一在重构时再放开
import type { Schema } from '@pkgjsf'

export type ActionDefine = {
  key: string
  title: string
  icon?: string
  schema?: Schema
  default?: Record<string, any>
  handler?: (config?: any) => void
  preview?: (props: { config: any }) => any
}

export const defineAction = (action: ActionDefine) => {
  return action
}
