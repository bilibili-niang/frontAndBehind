/**
 * AI 审查 LLM 适配器注册表单测（纯逻辑，不发真实网络请求）
 *
 * 覆盖：标识符解析（显式/缺省/未知 fail fast）、模型解析（锁定/覆盖/默认）、
 *       动态切换语义（改 process.env 即生效，模拟改 .env 后不重启的下一轮任务）
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { currentAdapter, currentModel, listProviders, LlmFatalError } from '@/service/Share/AiReviewService/llmClient'

/** 清空所有 AI_REVIEW 相关 env，保证各用例独立 */
function resetEnv() {
  delete process.env.AI_REVIEW_PROVIDER
  delete process.env.AI_REVIEW_MODEL
  delete process.env.AI_REVIEW_STEPFUN_KEY
}

test('显式 m3 标识符：走内网 LiteLLM 通道且模型锁定 MiniMax-M3（env 也不覆盖）', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'm3'
  process.env.AI_REVIEW_MODEL = 'step-3.7-flash' // 即使残留了旧模型配置，m3 也不受影响
  assert.equal(currentAdapter().id, 'm3')
  assert.equal(currentModel(), 'MiniMax-M3')
})

test('显式 litellm 标识符：模型可被 AI_REVIEW_MODEL 覆盖（网关通用通道）', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'litellm'
  process.env.AI_REVIEW_MODEL = 'some-other-model'
  assert.equal(currentAdapter().id, 'litellm')
  assert.equal(currentModel(), 'some-other-model')
})

test('显式 litellm 未配模型：回落默认 MiniMax-M3', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'litellm'
  assert.equal(currentModel(), 'MiniMax-M3')
})

test('显式 stepfun 标识符：默认模型 step-3.7-flash', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'stepfun'
  assert.equal(currentAdapter().id, 'stepfun')
  assert.equal(currentModel(), 'step-3.7-flash')
})

test('未配置 provider 且有 StepFun key：自动判定 stepfun', () => {
  resetEnv()
  process.env.AI_REVIEW_STEPFUN_KEY = 'sk-test-key'
  assert.equal(currentAdapter().id, 'stepfun')
})

test('未配置 provider 且无任何 key：自动判定内网 litellm', () => {
  resetEnv()
  assert.equal(currentAdapter().id, 'litellm')
})

test('未知标识符：fail fast 抛 LlmFatalError 并列出可用标识符', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'gpt-999'
  assert.throws(() => currentAdapter(), (e: unknown) => {
    assert.ok(e instanceof LlmFatalError)
    const msg = String((e as Error).message)
    assert.ok(msg.includes('gpt-999'), '报错应回显错误标识符')
    for (const id of ['stepfun', 'glm', 'litellm', 'm3']) {
      assert.ok(msg.includes(id), `报错应列出可用标识符 ${id}`)
    }
    return true
  })
})

test('动态切换：同进程内改 env 即刻生效（模拟改 .env 后下一轮任务不重启）', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'stepfun'
  assert.equal(currentModel(), 'step-3.7-flash')
  process.env.AI_REVIEW_PROVIDER = 'm3'
  assert.equal(currentModel(), 'MiniMax-M3')
  process.env.AI_REVIEW_PROVIDER = 'litellm'
  process.env.AI_REVIEW_MODEL = 'custom-model'
  assert.equal(currentModel(), 'custom-model')
})

test('listProviders：返回全部注册标识符及元信息', () => {
  resetEnv()
  const providers = listProviders()
  assert.deepEqual(
    providers.map((p) => p.id),
    ['stepfun', 'glm', 'litellm', 'm3']
  )
  const m3 = providers.find((p) => p.id === 'm3')
  assert.ok(m3, '应包含 m3')
  assert.equal(m3!.defaultModel, 'MiniMax-M3')
})

test('m3 与 litellm 共用内网协议实现（chatOnce 同引用）', () => {
  resetEnv()
  process.env.AI_REVIEW_PROVIDER = 'm3'
  const m3Impl = currentAdapter().chatOnce
  process.env.AI_REVIEW_PROVIDER = 'litellm'
  const litellmImpl = currentAdapter().chatOnce
  resetEnv()
  assert.equal(m3Impl, litellmImpl)
})

test('LlmContentRejectedError 是独立错误类（非 LlmFatalError，不触发熔断）', () => {
  const { LlmContentRejectedError } = require('@/service/Share/AiReviewService/llmClient')
  const e = new LlmContentRejectedError('new_sensitive')
  assert.ok(!(e instanceof LlmFatalError), '不应是 LlmFatalError（熔断类）')
  assert.ok(e instanceof Error)
})
