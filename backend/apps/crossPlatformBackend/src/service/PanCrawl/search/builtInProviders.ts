import type { ProviderType } from './providerRegistry'

/**
 * 内置搜索 Provider 配置（启动时确保存在，不可通过前端删除）
 *
 * 增加新内置 Provider：
 *  1. 在 BUILT_IN_PROVIDERS 添加配置
 *  2. providerRegistry.createProvider 加 case
 *  3. 删除旧版字段兼容逻辑（如果有）
 */

export interface BuiltInProviderSpec {
  /** 固定 type，必须与 providerRegistry 的 ProviderType 匹配 */
  type: ProviderType
  /** 显示名称 */
  name: string
  /** 是否默认启用 */
  isEnabled: boolean
  /** 优先级（越小越优先） */
  priority: number
  /** 默认 config */
  defaultConfig: Record<string, any>
}

export const BUILT_IN_PROVIDERS: BuiltInProviderSpec[] = [
  {
    type: 'duckduckgo',
    name: 'DuckDuckGo（内置）',
    isEnabled: true,
    priority: 99,
    defaultConfig: {
      region: 'cn',
      maxResults: 10,
      timeoutMs: 15000
    }
  },
  {
    type: 'bing',
    name: 'Bing（内置）',
    isEnabled: true,
    priority: 10,
    defaultConfig: {
      language: 'zh-CN',
      maxResults: 10,
      timeoutMs: 15000
    }
  }
]

/** 按 type 索引（O(1) 查询） */
export const BUILT_IN_BY_TYPE = new Map<ProviderType, BuiltInProviderSpec>(
  BUILT_IN_PROVIDERS.map(p => [p.type, p])
)