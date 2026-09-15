/**
 * m3 适配器真实探针：验证「本机 → 公司代理 → LiteLLM 网关 → MiniMax-M3」全链路
 *
 * 直接 import 项目内 llmClient.ts（零内部依赖，可独立加载），
 * 依次验证：适配器解析 → pingGateway 探活 → 一次真实 chat（含响应解析）。
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/probe.mts
 */
process.env.AI_REVIEW_PROVIDER = 'm3'

const llm = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
)

console.log('适配器:', llm.currentAdapter().id, '| 模型:', llm.currentModel())

console.log('\n[1/2] 探活 pingGateway ...')
await llm.pingGateway()
console.log('探活 OK（代理→网关→模型全链路可达）')

console.log('\n[2/2] 真实 chat（要求原样回显）...')
const r = await llm.chat({
  system: '你是连通性测试助手，严格按用户要求回复。',
  user: '请原样输出这串字符：HELLO-M3-PROBE',
  maxTokens: 512
})
console.log('返回文本:', JSON.stringify(r.text.slice(0, 120)))
console.log('usage:', JSON.stringify(r.usage))
console.log('\n全部通过')
