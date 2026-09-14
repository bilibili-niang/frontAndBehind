/**
 * AI 审查 LLM 客户端 —— 双通道：
 *   - stepfun（家里外网用）：Step Plan 订阅端点 https://api.stepfun.com/step_plan/v1/chat/completions
 *     （OpenAI 兼容协议，HTTPS 直连）；可用模型含 step-3.7-flash / step-3.5-flash / step-router-v1 等
 *   - litellm（公司内网用）：内网 LiteLLM 网关 + MiniMax-M3（Anthropic messages 协议，必走公司代理）
 *
 * 通道选择：env AI_REVIEW_PROVIDER=stepfun|litellm 显式指定；缺省按「有无 StepFun key」自动判定。
 *
 * 实测结论（2026-09-14，见 .docs/09-14/AI资源审查需求.md §5）：
 *   - litellm 端点 http://172.21.103.57:4000/v1/messages（Anthropic 协议，非 OpenAI）
 *   - litellm 必须走公司代理 http://172.21.101.102:8050（直连超时）；目标是 http:// 明文地址，
 *     走 HTTP 代理无需 CONNECT，http.request 用「请求行绝对 URL + Host 头」即可，零依赖
 *   - litellm 模型名必须为 MiniMax-M3（不能带 [1m] 后缀，否则 403 team_model_access_denied）
 */
import http from 'node:http'
import https from 'node:https'

// ---- StepFun 通道配置（Step Plan 订阅端点，Mini Plan 有效期至 2026-09-29）----
const STEPFUN_API_HOST = process.env.AI_REVIEW_STEPFUN_HOST || 'api.stepfun.com'
const STEPFUN_CHAT_PATH = process.env.AI_REVIEW_STEPFUN_PATH || '/step_plan/v1/chat/completions'
const STEPFUN_KEY = process.env.AI_REVIEW_STEPFUN_KEY || '2cELMzAnssTMkaGlEhvoYXxJlk30SuJo8I0EMrvqybUuCtmrfwSVpOJul7lxhS10C'

// ---- LiteLLM 内网通道配置 ----
const GATEWAY_HOST = process.env.AI_REVIEW_GATEWAY_HOST || '172.21.103.57'
const GATEWAY_PORT = Number(process.env.AI_REVIEW_GATEWAY_PORT || 4000)
const PROXY_HOST = process.env.AI_REVIEW_PROXY_HOST || '172.21.101.102'
const PROXY_PORT = Number(process.env.AI_REVIEW_PROXY_PORT || 8050)
/** 内网网关虚拟 key（出内网即不可用，泄露面可控；可用 env 覆盖） */
const LITELLM_KEY = process.env.AI_REVIEW_API_KEY || 'sk-ehwNSiDKeGLQtHoGfz9McA'

type Provider = 'stepfun' | 'litellm'
const PROVIDER: Provider =
  (process.env.AI_REVIEW_PROVIDER as Provider) || (STEPFUN_KEY ? 'stepfun' : 'litellm')

/** 各通道默认模型（env AI_REVIEW_MODEL 可覆盖）；Step Plan 可用模型以订阅页为准 */
const DEFAULT_MODEL: Record<Provider, string> = {
  stepfun: 'step-3.7-flash',
  litellm: 'MiniMax-M3'
}
/** 该 key 可用的模型清单里选定的审查模型 */
export const REVIEW_MODEL = process.env.AI_REVIEW_MODEL || DEFAULT_MODEL[PROVIDER]

const TIMEOUT_MS = 90_000
/** 审查调用预算：step-3.7-flash 是推理模型（推理与答案共享预算），大合集 works JSON 输出大，1600 会截断 */
const MAX_TOKENS = 4000
/** 探活专用预算（实测推理模型预算 <50 会被推理耗尽导致 content 为空） */
const PROBE_MAX_TOKENS = 512

/** 不可重试错误（403/401 额度/权限类），触发后整轮熔断 */
export class LlmFatalError extends Error {}

interface ChatOptions {
  system: string
  user: string
  maxTokens?: number
}

/** 单次对话（含网络/5xx 一次重试；provider 分发与解析的完整封装） */
export async function chat(options: ChatOptions): Promise<{ text: string; usage: any }> {
  try {
    return await callOnce(options)
  } catch (e: any) {
    if (e instanceof LlmFatalError) throw e
    // 网络/5xx/超时抖动：短暂等待后重试一次
    await sleep(2500)
    return await callOnce(options)
  }
}

function callOnce(options: ChatOptions): Promise<{ text: string; usage: any }> {
  return PROVIDER === 'stepfun' ? stepfunOnce(options) : litellmOnce(options)
}

/** StepFun：OpenAI 兼容 /v1/chat/completions，HTTPS 直连（家里外网环境） */
function stepfunOnce({ system, user, maxTokens = MAX_TOKENS }: ChatOptions): Promise<{ text: string; usage: any }> {
  const body = JSON.stringify({
    model: REVIEW_MODEL,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    stream: false
  })
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: STEPFUN_API_HOST,
        port: 443,
        method: 'POST',
        path: STEPFUN_CHAT_PATH,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${STEPFUN_KEY}`,
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: TIMEOUT_MS
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8')
          const status = res.statusCode || 0
          if (status === 401 || status === 403) {
            return reject(new LlmFatalError(`StepFun 拒绝(${status})，key/额度/模型权限问题：${text.slice(0, 300)}`))
          }
          if (status === 429) {
            return reject(new Error(`StepFun 限流(429)：${text.slice(0, 200)}`))
          }
          if (status >= 500) {
            return reject(new Error(`StepFun 5xx：HTTP ${status} ${text.slice(0, 200)}`))
          }
          if (status !== 200) {
            return reject(new Error(`HTTP ${status}：${text.slice(0, 200)}`))
          }
          try {
            const json = JSON.parse(text)
            const out = json?.choices?.[0]?.message?.content ?? ''
            if (!out) return reject(new Error(`响应无文本内容：${text.slice(0, 300)}`))
            resolve({ text: out, usage: json?.usage ?? null })
          } catch {
            reject(new Error(`响应非 JSON：${text.slice(0, 300)}`))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('请求超时(90s)')))
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

/** LiteLLM 内网：Anthropic messages 协议走公司 HTTP 代理（公司内网环境） */
function litellmOnce({ system, user, maxTokens = MAX_TOKENS }: ChatOptions): Promise<{ text: string; usage: any }> {
  const body = JSON.stringify({
    model: REVIEW_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }]
  })
  return new Promise((resolve, reject) => {
    // http 明文目标走 HTTP 代理：请求行写绝对 URL，Host 指向真实网关
    const req = http.request(
      {
        host: PROXY_HOST,
        port: PROXY_PORT,
        method: 'POST',
        path: `http://${GATEWAY_HOST}:${GATEWAY_PORT}/v1/messages`,
        headers: {
          Host: `${GATEWAY_HOST}:${GATEWAY_PORT}`,
          'Content-Type': 'application/json',
          'x-api-key': LITELLM_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: TIMEOUT_MS
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8')
          const status = res.statusCode || 0
          if (status === 403) {
            return reject(new LlmFatalError(`网关拒绝(403)，额度或模型权限问题：${text.slice(0, 300)}`))
          }
          if (status === 401) {
            return reject(new LlmFatalError(`鉴权失败(401)：${text.slice(0, 300)}`))
          }
          if (status >= 500) {
            return reject(new Error(`网关 5xx：HTTP ${status} ${text.slice(0, 200)}`))
          }
          if (status !== 200) {
            return reject(new Error(`HTTP ${status}：${text.slice(0, 200)}`))
          }
          try {
            const json = JSON.parse(text)
            const blocks = json?.content ?? []
            const out = blocks
              .filter((b: any) => b?.type === 'text')
              .map((b: any) => b?.text || '')
              .join('')
            if (!out) return reject(new Error(`响应无文本内容：${text.slice(0, 300)}`))
            resolve({ text: out, usage: json?.usage ?? null })
          } catch {
            reject(new Error(`响应非 JSON：${text.slice(0, 300)}`))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('请求超时(90s)')))
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

/** 启动探活：发一个最小请求确认「全链路」可用（stepfun=HTTPS 直连；litellm=代理→网关→模型） */
export async function pingGateway(): Promise<void> {
  const { text } = await chat({ system: 'You are a health probe.', user: 'Reply with just OK', maxTokens: PROBE_MAX_TOKENS })
  if (!text.trim().toUpperCase().includes('OK')) {
    throw new Error(`网关探活返回异常：${text.slice(0, 100)}`)
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}
