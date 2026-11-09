/**
 * LLM 供应商配置服务单测（cron_config KV 逻辑，repo 用内存 stub 不连真库）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../../.test/crossPlatformBackend/unit/llm-provider-config.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { LlmProviderConfigService, maskApiKey } from '../../../backend/apps/crossPlatformBackend/src/service/Llm/llmProviderConfigService'

/** 内存 KV stub：替换实例的 configRepo 私有属性（与 CronConfigRepository 的 getJson/setJson 契约一致） */
function withMemoryRepo(service: LlmProviderConfigService, store: Map<string, any>) {
  const repo = {
    async getJson<T>(key: string, fallback: T): Promise<T> {
      return (store.has(key) ? store.get(key) : fallback) as T
    },
    async setJson(key: string, value: any, _remark?: string): Promise<void> {
      store.set(key, value)
    }
  }
  ;(service as any).configRepo = repo
  return store
}

function newService(store = new Map<string, any>()) {
  const service = new LlmProviderConfigService()
  withMemoryRepo(service, store)
  return service
}

test('maskApiKey：非空遮蔽为 ******，空返回空串', () => {
  assert.equal(maskApiKey('sk-abc'), '******')
  assert.equal(maskApiKey(''), '')
  assert.equal(maskApiKey(undefined), '')
})

test('initialize：DB 空时按适配器注册表播种 4 条内置记录，默认跟随 env AI_REVIEW_PROVIDER', async () => {
  process.env.AI_REVIEW_PROVIDER = 'glm'
  const store = new Map<string, any>()
  const service = newService(store)
  await service.initialize()

  const providers = store.get('llm_providers')
  assert.equal(providers.length, 4)
  assert.deepEqual(providers.map((p: any) => p.id).sort(), ['glm', 'litellm', 'm3', 'stepfun'])
  assert.equal(store.get('llm_default_provider'), 'glm')
  assert.ok(providers.every((p: any) => p.isBuiltIn && p.isEnabled))

  // 幂等：已有记录不覆盖
  await service.initialize()
  assert.equal(store.get('llm_providers').length, 4)
})

test('updateProvider：改名称/密钥生效，内置 adapter 不可改，默认联动写 KV', async () => {
  process.env.AI_REVIEW_PROVIDER = 'glm'
  const service = newService()
  await service.initialize()

  const updated = await service.updateProvider('glm', { name: '我的智谱', apiKey: 'sk-new-key' })
  assert.equal(updated.name, '我的智谱')
  assert.equal(updated.apiKey, 'sk-new-key')

  await assert.rejects(() => service.updateProvider('glm', { adapter: 'stepfun' }), /不可修改/)
  await assert.rejects(() => service.updateProvider('not-exist', { name: 'x' }), /不存在/)
})

test('setDefaultProvider：写入默认 KV 且记录 isDefault 互斥', async () => {
  process.env.AI_REVIEW_PROVIDER = 'glm'
  const service = newService()
  await service.initialize()

  await service.setDefaultProvider('stepfun')
  assert.equal(await (service as any).configRepo.getJson('llm_default_provider', null), 'stepfun')
  const providers = await service.getProviders()
  assert.equal(providers.find((p) => p.id === 'stepfun')?.isDefault, true)
  assert.equal(providers.find((p) => p.id === 'glm')?.isDefault, false)
  await assert.rejects(() => service.setDefaultProvider('not-exist'), /不存在/)
})

test('toggleProvider：禁用默认供应商时清除默认标记，getDefaultProvider 回退第一个启用项', async () => {
  process.env.AI_REVIEW_PROVIDER = 'glm'
  const service = newService()
  await service.initialize()

  await service.toggleProvider('glm', false)
  assert.equal(await (service as any).configRepo.getJson('llm_default_provider', null), null)

  // 全部禁用 → 无默认
  for (const p of await service.getProviders()) await service.toggleProvider(p.id, false)
  assert.equal(await service.getDefaultProvider(), undefined)

  // 启用 stepfun（未设默认）→ 回退第一个启用项
  await service.toggleProvider('stepfun', true)
  const fallback = await service.getDefaultProvider()
  assert.equal(fallback?.id, 'stepfun')
})

test('normalizeApiKey：****** 保留原 key，普通值透传，undefined 不动', () => {
  const service = new LlmProviderConfigService()
  assert.equal(service.normalizeApiKey('******', 'sk-kept'), 'sk-kept')
  assert.equal(service.normalizeApiKey('sk-new', 'sk-kept'), 'sk-new')
  assert.equal(service.normalizeApiKey(undefined, 'sk-kept'), undefined)
})
