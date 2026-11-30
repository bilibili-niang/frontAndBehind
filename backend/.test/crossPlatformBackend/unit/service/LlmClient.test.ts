/**
 * LlmClient 单元测试（方案 §5 svc 矩阵：prompt/消息组装与通道解析，不发真实请求）
 *
 * 覆盖：
 *   ① listProviders 契约（四通道注册：stepfun/glm/litellm/m3）
 *   ② resolveChannel 通道解析（显式 override / 未知标识符 fail fast / 无默认供应商 fail fast）
 *   ③ currentModel：lockedModel 优先、AI_REVIEW_MODEL 仅 litellm 生效、直连通道用默认模型
 *   ④ getAdapterById 纯查找 + resolveChannel 空参走默认
 *   ⑤ stepfunOnce 消息组装（https.request 假件捕获 body：messages 顺序/model/max_tokens/stream）
 *   ⑥ stepfunOnce 响应解析 + 401→LlmFatalError + finish_reason=length 预算耗尽诊断
 *   ⑦ glmOnce 消息组装（coding 端点 + Bearer key）
 *   ⑧ chat 非致命错误重试一次（约 2.5s sleep 后第二次成功）
 *   ⑨ chatStream 走 litellm（Anthropic 网关协议）整段回调 onDelta
 *
 * 架构口径（710180c0 供应商配置迁 cron_config 后）：
 *   通道解析不再读 env——`resolveChannel()` 每次现读 DB（llmProviderConfigService），
 *   env AI_REVIEW_PROVIDER / 各通道 key 仅作首次播种。故单测用「原型补丁」替换
 *   getDefaultProvider / getEnabledProviderByAdapter（与邮件测试补 CronConfigRepository 同范式），
 *   不连库、不读 env；`getAdapterById` 是纯查找可直接断言。
 *
 * 手法：https.request / http.request 就地补丁为假 ClientRequest（守卫兜底零外呼）；
 *       env 动态读取项在用例内改写并在 after 还原。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/LlmClient.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import https from 'node:https'

import {
  chat,
  chatStream,
  currentModel,
  getAdapterById,
  listProviders,
  resolveChannel,
  LlmFatalError
} from '../../../../apps/crossPlatformBackend/src/service/Llm/llmClient'
import { LlmProviderConfigService } from '../../../../apps/crossPlatformBackend/src/service/Llm/llmProviderConfigService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// ---- env 快照/还原（currentModel 每次调用动态读 env） ----
const savedEnv: Record<string, string | undefined> = {}
function setEnv(key: string, value: string | undefined): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key]
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
}
after(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

// ---- 供应商解析补丁：resolveChannel 现读 DB（cron_config），单测就地替换返回值 ----
const KNOWN_ADAPTERS = ['stepfun', 'glm', 'litellm', 'm3', 'mimo']
function providerRecord(adapter: string, isDefault: boolean) {
  return {
    id: `p_${adapter}`,
    name: `单测-${adapter}`,
    adapter,
    apiKey: `sk-unit-${adapter}`,
    isEnabled: true,
    isDefault,
    isBuiltIn: true
  }
}
/** 把默认供应商钉到 defaultAdapter；按 adapter 查找只认四条内置通道（未知返回 undefined 触发 fail fast） */
function patchProvider(defaultAdapter: string): () => void {
  const proto = LlmProviderConfigService.prototype as any
  const origDefault = proto.getDefaultProvider
  const origByAdapter = proto.getEnabledProviderByAdapter
  proto.getDefaultProvider = async () => providerRecord(defaultAdapter, true)
  proto.getEnabledProviderByAdapter = async (adapter: string) =>
    KNOWN_ADAPTERS.includes(adapter) ? providerRecord(adapter, adapter === defaultAdapter) : undefined
  return () => {
    proto.getDefaultProvider = origDefault
    proto.getEnabledProviderByAdapter = origByAdapter
  }
}
/** 无任何可用供应商（默认查询返回 undefined） */
function patchNoProvider(): () => void {
  const proto = LlmProviderConfigService.prototype as any
  const origDefault = proto.getDefaultProvider
  proto.getDefaultProvider = async () => undefined
  return () => {
    proto.getDefaultProvider = origDefault
  }
}

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

// ---- http(s) 假件：捕获 options + body，按剧本回放响应 ----
interface CapturedCall {
  opts: any
  body: any
}
type Scenario = (call: CapturedCall, seq: number) => { status: number; body: string } | { fail: Error }

/**
 * 替换 https.request（或 http.request）为假件：
 * req.write 记录 body，req.end 按 scenario 回放响应（cb(res) 先行，再 emit data/end）或 emit error。
 */
function installFakeRequest(mod: { request: unknown }, scenario: Scenario) {
  const calls: CapturedCall[] = []
  const original = mod.request
  ;(mod as any).request = (opts: any, cb: (res: EventEmitter) => void) => {
    let bodyChunk: Buffer | undefined
    const req: any = new EventEmitter()
    req.write = (chunk: Buffer) => {
      bodyChunk = chunk
    }
    req.destroy = () => {}
    req.end = () => {
      const call: CapturedCall = { opts, body: bodyChunk ? JSON.parse(bodyChunk.toString('utf-8')) : null }
      const seq = calls.length
      calls.push(call)
      const outcome = scenario(call, seq)
      queueMicrotask(() => {
        if ('fail' in outcome) {
          req.emit('error', outcome.fail)
          return
        }
        const res = new EventEmitter() as any
        res.statusCode = outcome.status
        cb(res)
        res.emit('data', Buffer.from(outcome.body, 'utf-8'))
        res.emit('end')
      })
    }
    return req
  }
  return { calls, restore: () => ((mod as any).request = original) }
}

const okOpenAiBody = (text: string) =>
  JSON.stringify({ choices: [{ message: { content: text }, finish_reason: 'stop' }], usage: { total_tokens: 5 } })

test('① listProviders：五通道注册契约', () => {
  const list = listProviders()
  const ids = list.map((a) => a.id).sort()
  assert.deepEqual(ids, ['glm', 'litellm', 'm3', 'mimo', 'stepfun'])
  const m3 = list.find((a) => a.id === 'm3')
  assert.equal(m3?.defaultModel, 'MiniMax-M3', 'm3 锁定 MiniMax-M3')
  const stepfun = list.find((a) => a.id === 'stepfun')
  assert.equal(stepfun?.defaultModel, 'step-3.7-flash')
  const mimo = list.find((a) => a.id === 'mimo')
  assert.equal(mimo?.defaultModel, 'mimo-v2.6-flash', 'MiMo Token Plan 默认 flash 模型')
})

test('② resolveChannel：显式 override / 未知标识符 fail fast / 无默认供应商 fail fast', async () => {
  // 显式 override：按适配器标识符取启用中的供应商（不看默认位）
  const restore = patchProvider('stepfun')
  try {
    assert.equal((await resolveChannel('glm')).adapter.id, 'glm', 'override 显式优先于默认')
    assert.equal((await resolveChannel('  ')).adapter.id, 'stepfun', '空白串视为未配置走默认')
    assert.equal((await resolveChannel()).adapter.id, 'stepfun', '空参走默认供应商')
    await assert.rejects(
      () => resolveChannel('nope'),
      (err: any) => {
        assert.ok(err instanceof LlmFatalError)
        assert.match(err.message, /provider="nope" 无启用中的供应商记录/)
        return true
      },
      '未知适配器标识符必须 fail fast（不静默回落默认）'
    )
  } finally {
    restore()
  }
  // 无任何启用供应商 → fail fast，不静默降级
  const restoreNone = patchNoProvider()
  try {
    await assert.rejects(
      () => resolveChannel(),
      (err: any) => {
        assert.ok(err instanceof LlmFatalError)
        assert.match(err.message, /无可用 LLM 供应商/)
        return true
      }
    )
  } finally {
    restoreNone()
  }
})

test('③ currentModel：lockedModel 优先 / AI_REVIEW_MODEL 仅 litellm 生效 / 直连通道固定默认', () => {
  setEnv('AI_REVIEW_MODEL', 'Custom-Model')
  const litellm = getAdapterById('litellm')
  assert.equal(currentModel(litellm), 'Custom-Model', '内网网关模型走 AI_REVIEW_MODEL')
  const m3 = getAdapterById('m3')
  assert.equal(currentModel(m3), 'MiniMax-M3', 'lockedModel 连 env 也不覆盖（一键切换语义确定）')
  const glm = getAdapterById('glm')
  assert.equal(currentModel(glm), 'glm-4.6', '直连通道模型名与平台绑定，2026-10-06 起不受 env 影响')
  const stepfun = getAdapterById('stepfun')
  assert.equal(currentModel(stepfun), 'step-3.7-flash')
  setEnv('AI_REVIEW_MODEL', undefined)
  assert.equal(currentModel(litellm), 'MiniMax-M3', 'env 缺省回网关默认')
})

test('④ getAdapterById 纯查找：已知标识符直取 / 未知 fail fast（不读 DB）', () => {
  assert.equal(getAdapterById('m3').id, 'm3')
  assert.equal(getAdapterById('  stepfun  ').id, 'stepfun', '首尾空白裁剪')
  assert.equal(getAdapterById('glm').defaultModel, 'glm-4.6')
  assert.throws(() => getAdapterById('claude'), (err: any) => {
    assert.ok(err instanceof LlmFatalError)
    assert.match(err.message, /未知 LLM provider="claude"/)
    assert.match(err.message, /stepfun \/ glm \/ mimo \/ litellm \/ m3/, '报错必须列出可用标识符')
    return true
  })
})

test('⑤ stepfunOnce 消息组装：OpenAI 兼容 body 与端点参数', async () => {
  const restore = patchProvider('stepfun')
  const fake = installFakeRequest(https, () => ({ status: 200, body: okOpenAiBody('组装验证') }))
  try {
    const result = await chat({ system: '你是系统提示', user: '用户输入', maxTokens: 1234 })
    assert.equal(result.text, '组装验证')
    assert.deepEqual(result.usage, { total_tokens: 5 })
    const { opts, body } = fake.calls[0]
    assert.equal(opts.host, process.env.AI_REVIEW_STEPFUN_HOST || 'api.stepfun.com')
    assert.equal(opts.port, 443)
    assert.equal(opts.method, 'POST')
    assert.match(opts.path, /\/chat\/completions$/)
    assert.match(opts.headers.Authorization, /^Bearer /)
    assert.equal(body.model, 'step-3.7-flash')
    assert.equal(body.max_tokens, 1234)
    assert.equal(body.stream, false)
    assert.deepEqual(body.messages, [
      { role: 'system', content: '你是系统提示' },
      { role: 'user', content: '用户输入' }
    ])
    assert.equal(opts.headers['Content-Length'], Buffer.byteLength(JSON.stringify(body)))
  } finally {
    fake.restore()
    restore()
  }
})

test('⑥ stepfunOnce：401 归类 LlmFatalError；finish_reason=length 给预算耗尽诊断', async () => {
  let seq = 0
  const fake = installFakeRequest(https, () => {
    seq++
    if (seq === 1) return { status: 401, body: 'unauthorized' }
    return {
      status: 200,
      body: JSON.stringify({ choices: [{ finish_reason: 'length', message: { reasoning: '思考串' } }] })
    }
  })
  try {
    // 注意：chat 会重试一次非致命错误，这里直接取适配器 chatOnce 观察单次行为
    const adapter = getAdapterById('stepfun')
    await assert.rejects(
      () => adapter.chatOnce({ system: 's', user: 'u' }, 'step-3.7-flash', 'sk-unit'),
      (err: any) => {
        assert.ok(err instanceof LlmFatalError)
        assert.match(err.message, /StepFun 拒绝\(401\)/)
        return true
      }
    )
    await assert.rejects(
      () => adapter.chatOnce({ system: 's', user: 'u' }, 'step-3.7-flash', 'sk-unit'),
      /输出预算耗尽于思考阶段/,
      'finish_reason=length 必须指向 max_tokens 预算而非笼统「无内容」'
    )
  } finally {
    fake.restore()
  }
})

test('⑦ glmOnce 消息组装：智谱 GLM coding 端点 + Bearer key（假件捕获，零外呼）', async () => {
  // key 由 resolveChannel 按供应商记录传入（710180c0 后不再读 env），单测直接给假 key；
  // 缺 key 分支 = glmOnce 收到空串 fail fast，另行断言
  const fake = installFakeRequest(https, () => ({
    status: 200,
    body: JSON.stringify({ choices: [{ message: { content: 'GLM-组装' } }], usage: { total_tokens: 3 } })
  }))
  try {
    const glm = getAdapterById('glm')
    const result = await glm.chatOnce({ system: 'GLM 系统词', user: 'GLM 用户词', maxTokens: 512 }, 'glm-4.6', 'sk-unit-glm')
    assert.equal(result.text, 'GLM-组装')
    const { opts, body } = fake.calls[0]
    assert.equal(opts.host, 'open.bigmodel.cn', '智谱 GLM 直连域名')
    assert.match(opts.path, /\/api\/coding\/paas\/v4\/chat\/completions$/, 'coding 套餐专属端点（env AI_REVIEW_GLM_HOST 默认）')
    assert.equal(opts.port, 443)
    assert.equal(opts.headers.Authorization, 'Bearer sk-unit-glm', '供应商记录的 key 进 Bearer 头')
    assert.equal(body.model, 'glm-4.6')
    assert.equal(body.max_tokens, 512)
    assert.equal(body.stream, false)
    assert.deepEqual(body.messages, [
      { role: 'system', content: 'GLM 系统词' },
      { role: 'user', content: 'GLM 用户词' }
    ])
  } finally {
    fake.restore()
  }
  // 空 key fail fast：不再静默发出无鉴权请求
  await assert.rejects(
    () => getAdapterById('glm').chatOnce({ system: 's', user: 'u' }, 'glm-4.6', ''),
    (err: any) => {
      assert.ok(err instanceof LlmFatalError)
      assert.match(err.message, /未配置 GLM 密钥/)
      return true
    }
  )
})

test('⑧ chat 非致命错误（网络抖动）重试一次后成功', async () => {
  const restore = patchProvider('stepfun')
  let seq = 0
  const fake = installFakeRequest(https, () => {
    seq++
    if (seq === 1) return { fail: new Error('ECONNRESET-FAKE') }
    return { status: 200, body: okOpenAiBody('重试成功') }
  })
  try {
    const result = await chat({ system: 's', user: 'u' })
    assert.equal(result.text, '重试成功')
    assert.equal(seq, 2, '首败后必须重试一次')
  } finally {
    fake.restore()
    restore()
  }
})

test('⑨ chatStream 走 litellm：Anthropic 网关协议整段回调', async () => {
  const restore = patchProvider('litellm')
  const fake = installFakeRequest(http, () => ({
    status: 200,
    body: JSON.stringify({ content: [{ type: 'text', text: '整段文本' }], usage: { output_tokens: 4 } })
  }))
  const deltas: string[] = []
  try {
    const result = await chatStream({ system: '网关系统词', user: '网关用户词' }, (d) => deltas.push(d))
    assert.equal(result.text, '整段文本')
    assert.deepEqual(deltas, ['整段文本'], 'litellm/m3 非真流式：整段一次性回调')
    const { opts, body } = fake.calls[0]
    assert.match(opts.path, /^http:\/\/172\.21\.103\.57:4000\/v1\/messages$/, '代理请求行为绝对 URL')
    assert.equal(opts.headers['anthropic-version'], '2023-06-01')
    assert.equal(opts.headers['x-api-key'], 'sk-unit-litellm', '供应商记录的 key 进 x-api-key')
    assert.equal(body.system, '网关系统词')
    assert.deepEqual(body.messages, [{ role: 'user', content: '网关用户词' }])
  } finally {
    fake.restore()
    restore()
  }
})
