import CronConfigRepository from '@/repository/CronConfigRepository'
import { providerRegistry, type ProviderConfig, type ProviderType } from './providerRegistry'

const CONFIG_KEY_PROVIDERS = 'pan_crawl_search_providers'
const CONFIG_KEY_DEFAULT = 'pan_crawl_default_provider'

export interface ProviderConfigInput {
  id?: string
  name: string
  type: ProviderType
  isEnabled?: boolean
  isDefault?: boolean
  priority?: number
  config: Record<string, any>
}

export class ProviderConfigService {
  private configRepo = new CronConfigRepository()

  async initialize(): Promise<void> {
    const providers = await this.getProviders()
    const defaultProviderId = await this.getDefaultProviderId()

    // 注册所有启用的提供者
    for (const provider of providers) {
      if (provider.isEnabled) {
        providerRegistry.register({
          ...provider,
          isDefault: provider.id === defaultProviderId
        })
      }
    }
  }

  async getProviders(): Promise<ProviderConfig[]> {
    return this.configRepo.getJson<ProviderConfig[]>(CONFIG_KEY_PROVIDERS, [])
  }

  async getProvider(id: string): Promise<ProviderConfig | undefined> {
    const providers = await this.getProviders()
    return providers.find(p => p.id === id)
  }

  async getDefaultProviderId(): Promise<string | null> {
    return this.configRepo.getJson<string | null>(CONFIG_KEY_DEFAULT, null)
  }

  async getDefaultProvider(): Promise<ProviderConfig | undefined> {
    const defaultId = await this.getDefaultProviderId()
    if (defaultId) {
      return this.getProvider(defaultId)
    }
    // 如果没有设置默认，返回第一个启用的
    const providers = await this.getProviders()
    return providers.find(p => p.isEnabled)
  }

  async addProvider(input: ProviderConfigInput): Promise<ProviderConfig> {
    const providers = await this.getProviders()
    
    // 生成ID
    const id = input.id || `${input.type}_${Date.now()}`
    
    // 检查ID是否已存在
    if (providers.some(p => p.id === id)) {
      throw new Error(`Provider with id ${id} already exists`)
    }

    const newProvider: ProviderConfig = {
      id,
      name: input.name,
      type: input.type,
      isEnabled: input.isEnabled ?? true,
      isDefault: input.isDefault ?? false,
      priority: input.priority ?? providers.length,
      config: input.config
    }

    // 如果设置为默认，取消其他默认
    if (newProvider.isDefault) {
      await this.setDefaultProviderId(id)
    }

    providers.push(newProvider)
    await this.configRepo.setJson(CONFIG_KEY_PROVIDERS, providers, '网盘爬取搜索接口配置')
    
    // 如果启用，注册到注册表
    if (newProvider.isEnabled) {
      providerRegistry.register(newProvider)
    }

    return newProvider
  }

  async updateProvider(id: string, input: Partial<ProviderConfigInput>): Promise<ProviderConfig> {
    const providers = await this.getProviders()
    const index = providers.findIndex(p => p.id === id)
    
    if (index === -1) {
      throw new Error(`Provider with id ${id} not found`)
    }

    const updatedProvider = {
      ...providers[index],
      ...input,
      id // 确保ID不变
    }

    // 如果设置为默认，取消其他默认
    if (updatedProvider.isDefault) {
      await this.setDefaultProviderId(id)
    }

    providers[index] = updatedProvider
    await this.configRepo.setJson(CONFIG_KEY_PROVIDERS, providers, '网盘爬取搜索接口配置')
    
    // 更新注册表
    providerRegistry.unregister(id)
    if (updatedProvider.isEnabled) {
      providerRegistry.register(updatedProvider)
    }

    return updatedProvider
  }

  async deleteProvider(id: string): Promise<void> {
    const providers = await this.getProviders()
    const filtered = providers.filter(p => p.id !== id)
    
    if (filtered.length === providers.length) {
      throw new Error(`Provider with id ${id} not found`)
    }

    await this.configRepo.setJson(CONFIG_KEY_PROVIDERS, filtered, '网盘爬取搜索接口配置')
    
    // 从注册表移除
    providerRegistry.unregister(id)
    
    // 如果删除的是默认提供者，清除默认设置
    const defaultId = await this.getDefaultProviderId()
    if (defaultId === id) {
      await this.setDefaultProviderId(null)
    }
  }

  async setDefaultProviderId(id: string | null): Promise<void> {
    await this.configRepo.setJson(CONFIG_KEY_DEFAULT, id, '默认搜索接口ID')
  }

  async setDefaultProvider(id: string): Promise<void> {
    const provider = await this.getProvider(id)
    if (!provider) {
      throw new Error(`Provider with id ${id} not found`)
    }
    
    // 更新提供者的isDefault状态
    await this.updateProvider(id, { isDefault: true })
    
    // 取消其他提供者的默认状态
    const providers = await this.getProviders()
    for (const p of providers) {
      if (p.id !== id && p.isDefault) {
        await this.updateProvider(p.id, { isDefault: false })
      }
    }
  }

  async toggleProvider(id: string, isEnabled: boolean): Promise<ProviderConfig> {
    return this.updateProvider(id, { isEnabled })
  }

  async testProvider(id: string): Promise<{ success: boolean; message: string }> {
    const provider = providerRegistry.get(id)
    if (!provider) {
      return { success: false, message: '提供者未注册或未启用' }
    }

    try {
      // 使用一个简单的测试查询
      const result = await provider.provider.search('test', 1)
      return { 
        success: true, 
        message: `测试成功，返回 ${result.results.length} 条结果` 
      }
    } catch (error: any) {
      return { 
        success: false, 
        message: `测试失败: ${error.message}` 
      }
    }
  }
}

// 单例实例
export const providerConfigService = new ProviderConfigService()