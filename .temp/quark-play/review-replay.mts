/**
 * AiReview stepfun 通道失败复现脚本（.temp/quark-play）
 *
 * 背景：2026-10-06 消息盒子「AI 识别完成 共1条 failed 1」——林正英电影大全，
 * llmClient 报「响应无文本内容」，响应 JSON content="" 而 reasoning 有思考片段。
 * 本脚本用真实 prompts（buildSystemPrompt/buildUserPrompt）+ 真实资源行直发 stepfun，
 * 打印 finish_reason / usage / reasoning 长度，定位 content 为空的准确根因。
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/quark-play/review-replay.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { buildSystemPrompt, buildUserPrompt } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/prompts.js')
const { detectTreeContentKind } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/treeKind.js')
// sampleTree 是 index.ts 模块内私有函数——内联同款实现（maxLines=200 缩进文本）
const sampleTree = (tree: any, maxLines = 200): string => {
  if (!tree) return '(无文件树)'
  const lines: string[] = []
  const walk = (node: any, depth: number) => {
    if (lines.length >= maxLines) return
    lines.push(`${'  '.repeat(depth)}${node.name ?? ''}${node.type === 'dir' ? '/' : ''}`)
    for (const child of node.children ?? []) walk(child, depth + 1)
  }
  walk(tree, 0)
  const NL = String.fromCharCode(10)
  return lines.slice(0, maxLines).join(NL) + (lines.length > maxLines ? NL + '...(截断)' : '')
}

const SHARE_ID = process.argv[2] || 'b40c448d30b44fe7b19eb3a32e836888' // 林正英电影大全（失败样例）

const share = await db.models.Share.findByPk(SHARE_ID)
if (!share) { console.error('资源不存在'); process.exit(1) }
const s = share.toJSON()
console.log('实验参数:', process.argv[3] || '(无)')
console.log('资源:', s.title, '|', s.platform, '| 树大小:', JSON.stringify(s.fileTree || {}).length)

const treeText = sampleTree(s.fileTree?.tree ?? null)
const treeKind = detectTreeContentKind(s.fileTree?.tree ?? null)
const userPrompt = buildUserPrompt({
  title: s.title,
  platform: s.platform,
  tmdbMeta: s.tmdbMeta ? { title: s.tmdbMeta.title, originalTitle: s.tmdbMeta.originalTitle ?? null, mediaType: s.tmdbMeta.mediaType, year: s.tmdbMeta.year ?? null } : undefined,
  treeKind,
  treeText,
})
const systemPrompt = buildSystemPrompt()
console.log('systemPrompt:', systemPrompt.length, '字符 | userPrompt:', userPrompt.length, '字符')

const { chat } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js')
console.log('通道:', (await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js')).currentAdapter().id, '| 模型:', (await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js')).currentModel())
const t0 = Date.now()
if (process.argv[5] === 'stepfun-direct') {
  const key = process.env.AI_REVIEW_STEPFUN_KEY
  const mt = Number(process.argv[4] || 20000)
  const res = await fetch('https://api.stepfun.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'step-3.7-flash', max_tokens: mt, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], stream: false }),
    signal: AbortSignal.timeout(300_000),
  })
  const json = await res.json()
  const ch = json?.choices?.[0] ?? {}
  const reasoning = ch.message?.reasoning || ch.message?.reasoning_content || ''
  console.log('HTTP:', res.status, '| finish:', ch.finish_reason, '| content:', (ch.message?.content || '').length, '| reasoning:', reasoning.length)
  console.log('usage:', JSON.stringify(json.usage ?? {}).slice(0, 260))
  console.log('content 前 300 字:', (ch.message?.content || '').slice(0, 300))
  process.exit(0)
}

try {
  const { text, usage } = await chat({ system: systemPrompt, user: userPrompt })
  console.log('耗时:', Math.round((Date.now() - t0) / 1000) + 's | content 长度:', text.length)
  console.log('usage:', JSON.stringify(usage ?? {}).slice(0, 260))
  console.log('content 前 400 字:', text.slice(0, 400))
} catch (e: any) {
  console.log('调用失败（', Math.round((Date.now() - t0) / 1000) + 's ）:', e?.message?.slice(0, 400))
}
process.exit(0)
