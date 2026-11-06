/**
 * LlmClient 单元测试（方案 §5 svc 矩阵：prompt/消息组装与通道解析，不发真实请求）
 *
 * 覆盖：
 *   ① listProviders 契约（四通道注册：stepfun/glm/litellm/m3）
 *   ② currentAdapter env 分支（显式优先 / 未知 fail fast / 无配置按 StepFun key 兜底）
 *   ③ currentModel：lockedModel 优先、AI_REVIEW_MODEL 仅 litellm 生效、直连通道用默认模型
 *   ④ resolveAdapter：空参回退 currentAdapter / 未知标识符 LlmFatalError
 *   ⑤ stepfunOnce 消息组装（https.request 假件捕获 body：messages 顺序/model/max_tokens/stream）
 *   ⑥ stepfunOnce 响应解析 + 401→LlmFatalError + finish_reason=length 预算耗尽诊断
 *   ⑦ glmOnce 缺 AI_REVIEW_GLM_KEY fail fast
 *   ⑧ chat 非致命错误重试一次（约 2.5s sleep 后第二次成功）
 *   ⑨ chatStream 走 litellm（Anthropic 网关协议）整段回调 onDelta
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
  currentAdapter,
  currentModel,
  listProviders,
  resolveAdapter,
  LlmFatalError
} from '../../../../apps/crossPlatformBackend/src/service/Llm/llmClient'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// ---- env 快照/还原（currentAdapter/currentModel 每次调用动态读 env） ----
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

test('① listProviders：四通道注册契约', () => {
  const list = listProviders()
  const ids = list.map((a) => a.id).sort()
  assert.deepEqual(ids, ['glm', 'litellm', 'm3', 'stepfun'])
  const m3 = list.find((a) => a.id === 'm3')
  assert.equal(m3?.defaultModel, 'MiniMax-M3', 'm3 锁定 MiniMax-M3')
  const stepfun = list.find((a) => a.id === 'stepfun')
  assert.equal(stepfun?.defaultModel, 'step-3.7-flash')
})

test('② currentAdapter：显式优先 / 未知 fail fast / 无配置按 StepFun key 兜底', () => {
  setEnv('AI_REVIEW_PROVIDER', 'glm')
  assert.equal(currentAdapter().id, 'glm')
  setEnv('AI_REVIEW_PROVIDER', 'nope')
  assert.throws(() => currentAdapter(), (err: any) => {
    assert.ok(err instanceof LlmFatalError)
    assert.match(err.message, /未知 AI_REVIEW_PROVIDER/)
    assert.match(err.message, /stepfun \/ glm \/ litellm \/ m3/)
    return true
  })
  // 未配置：有 StepFun key → stepfun；无 → litellm
  setEnv('AI_REVIEW_PROVIDER', undefined)
  const stepKey = process.env.AI_REVIEW_STEPFUN_KEY
  try {
    setEnv('AI_REVIEW_STEPFUN_KEY', 'sk-x')
    assert.equal(currentAdapter().id, 'stepfun')
    setEnv('AI_REVIEW_STEPFUN_KEY', undefined)
    assert.equal(currentAdapter().id, 'litellm', '无 key 默认内网 litellm')
  } finally {
    if (stepKey !== undefined) setEnv('AI_REVIEW_STEPFUN_KEY', stepKey)
  }
})

test('③ currentModel：lockedModel 优先 / AI_REVIEW_MODEL 仅 litellm 生效 / 直连通道固定默认', () => {
  setEnv('AI_REVIEW_MODEL', 'Custom-Model')
  const litellm = resolveAdapter('litellm')
  assert.equal(currentModel(litellm), 'Custom-Model', '内网网关模型走 AI_REVIEW_MODEL')
  const m3 = resolveAdapter('m3')
  assert.equal(currentModel(m3), 'MiniMax-M3', 'lockedModel 连 env 也不覆盖（一键切换语义确定）')
  const glm = resolveAdapter('glm')
  assert.equal(currentModel(glm), 'glm-4.6', '直连通道模型名与平台绑定，2026-10-06 起不受 env 影响')
  const stepfun = resolveAdapter('stepfun')
  assert.equal(currentModel(stepfun), 'step-3.7-flash')
  setEnv('AI_REVIEW_MODEL', undefined)
  assert.equal(currentModel(litellm), 'MiniMax-M3', 'env 缺省回网关默认')
})

test('④ resolveAdapter：空参回退 currentAdapter / 未知标识符 fail fast', () => {
  setEnv('AI_REVIEW_PROVIDER', 'm3')
  assert.equal(resolveAdapter()?.id, 'm3')
  assert.equal(resolveAdapter('  ')?.id, 'm3', '空白串视为未配置')
  assert.equal(resolveAdapter('stepfun')?.id, 'stepfun')
  assert.throws(() => resolveAdapter('claude'), (err: any) => {
    assert.ok(err instanceof LlmFatalError)
    assert.match(err.message, /未知 LLM provider/)
    return true
  })
  setEnv('AI_REVIEW_PROVIDER', undefined)
})

test('⑤ stepfunOnce 消息组装：OpenAI 兼容 body 与端点参数', async () => {
  setEnv('AI_REVIEW_PROVIDER', 'stepfun')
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
    setEnv('AI_REVIEW_PROVIDER', undefined)
  }
})

test('⑥ stepfunOnce：401 归类 LlmFatalError；finish_reason=length 给预算耗尽诊断', async () => {
  setEnv('AI_REVIEW_PROVIDER', 'stepfun')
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
    const adapter = resolveAdapter('stepfun')
    await assert.rejects(
      () => adapter.chatOnce({ system: 's', user: 'u' }, 'step-3.7-flash'),
      (err: any) => {
        assert.ok(err instanceof LlmFatalError)
        assert.match(err.message, /StepFun 拒绝\(401\)/)
        return true
      }
    )
    await assert.rejects(
      () => adapter.chatOnce({ system: 's', user: 'u' }, 'step-3.7-flash'),
      /输出预算耗尽于思考阶段/,
      'finish_reason=length 必须指向 max_tokens 预算而非笼统「无内容」'
    )
  } finally {
    fake.restore()
    setEnv('AI_REVIEW_PROVIDER', undefined)
  }
})

test('⑦ glmOnce 消息组装：智谱 GLM coding 端点 + Bearer key（假件捕获，零外呼）', async () => {
  // .env.development 已配置 AI_REVIEW_GLM_KEY（模块加载时快照），缺失分支不可在进程内构造，
  // 改测通道组装契约：host/path/Authorization 与 OpenAI 兼容 body
  const fake = installFakeRequest(https, () => ({
    status: 200,
    body: JSON.stringify({ choices: [{ message: { content: 'GLM-组装' } }], usage: { total_tokens: 3 } })
  }))
  try {
    const glm = resolveAdapter('glm')
    const result = await glm.chatOnce({ system: 'GLM 系统词', user: 'GLM 用户词', maxTokens: 512 }, 'glm-4.6')
    assert.equal(result.text, 'GLM-组装')
    const { opts, body } = fake.calls[0]
    assert.equal(opts.host, 'open.bigmodel.cn', '智谱 GLM 直连域名')
    assert.match(opts.path, /\/api\/coding\/paas\/v4\/chat\/completions$/, 'coding 套餐专属端点（env AI_REVIEW_GLM_HOST 默认）')
    assert.equal(opts.port, 443)
    assert.match(opts.headers.Authorization, /^Bearer \S+/, 'key 非空进 Bearer 头')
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
})

test('⑧ chat 非致命错误（网络抖动）重试一次后成功', async () => {
  setEnv('AI_REVIEW_PROVIDER', 'stepfun')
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
    setEnv('AI_REVIEW_PROVIDER', undefined)
  }
})

test('⑨ chatStream 走 litellm：Anthropic 网关协议整段回调', async () => {
  setEnv('AI_REVIEW_PROVIDER', 'litellm')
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
    assert.ok(opts.headers['x-api-key'].length > 0)
    assert.equal(body.system, '网关系统词')
    assert.deepEqual(body.messages, [{ role: 'user', content: '网关用户词' }])
  } finally {
    fake.restore()
    setEnv('AI_REVIEW_PROVIDER', undefined)
  }
})
