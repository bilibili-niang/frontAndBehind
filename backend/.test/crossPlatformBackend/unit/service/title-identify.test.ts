import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildIdentifySystemPrompt,
  buildIdentifyUserPrompt,
  fallbackIdentify,
  parseIdentifyOutput
} from '../../../../apps/crossPlatformBackend/src/service/Share/AiReviewService/titleIdentify'

test('片名识别 prompt：含防爬字母反推、集数判剧、年份括号禁令与安全规则', () => {
  const prompt = buildIdentifySystemPrompt()
  assert.match(prompt, /汉字之间插入的无意义拉丁字母/)
  assert.match(prompt, /A计划/)
  assert.match(prompt, /哆啦A梦/)
  assert.match(prompt, /连续编号集数/)
  assert.match(prompt, /不要带年份括号/)
  assert.match(prompt, /不可信数据/)
})

test('user prompt 注入文件树证据与形态预判', () => {
  const prompt = buildIdentifyUserPrompt({
    title: 'D斗🍍 全集',
    platform: '夸克',
    treeKind: 'video',
    treeText: 'D斗🍍 第001集.mp4',
    treeEvidenceText: '全树节点名频次 Top10：斗罗大陆2绝世唐门 59 次'
  })
  assert.match(prompt, /分享标题：D斗🍍 全集/)
  assert.match(prompt, /网盘平台：夸克/)
  assert.match(prompt, /内容形态预判（系统按文件树特征判定）：影视/)
  assert.match(prompt, /斗罗大陆2绝世唐门 59 次/)
})

test('解析 LLM 输出：剥围栏、清洗噪声 query、媒体类型与置信度', () => {
  const raw = `\`\`\`json
{"query":"D斗L罗D大L陆 第001集 4K 2026","mediaType":"tv","confidence":0.86,"evidence":["斗罗大陆/第001集.mp4","x"],"reason":"高频完整剧名"}
\`\`\``
  const parsed = parseIdentifyOutput(raw, 'D斗🍍 动态漫')
  assert.equal(parsed.mediaType, 'tv')
  assert.equal(parsed.confidence, 0.86)
  assert.ok(parsed.query.includes('斗罗大陆'))
  assert.ok(!parsed.query.includes('第001集'))
  assert.deepEqual(parsed.evidence, ['斗罗大陆/第001集.mp4', 'x'])
  assert.equal(parsed.reason, '高频完整剧名')
})

test('解析容错：非法置信度回落、非 movie/tv 归 movie、evidence 最多 5 条', () => {
  const raw = JSON.stringify({
    query: '肖申克的救赎',
    mediaType: 'book',
    confidence: 9,
    evidence: ['a', 'b', 'c', 'd', 'e', 'f']
  })
  const parsed = parseIdentifyOutput(raw)
  assert.equal(parsed.mediaType, 'movie')
  assert.equal(parsed.confidence, 0.5)
  assert.equal(parsed.evidence.length, 5)
})

test('解析失败：无 JSON / 空 query 抛错交由上层降级', () => {
  assert.throws(() => parseIdentifyOutput('不是 JSON'))
  assert.throws(() => parseIdentifyOutput('{"query":"","mediaType":"movie"}'))
})

test('降级识别：清洗防爬插入字母，形态像剧集才判 tv', () => {
  const movie = fallbackIdentify({ title: '32 L龙D都M猛H虎 2023 4K.mp4' })
  assert.equal(movie.source, 'fallback')
  assert.equal(movie.mediaType, 'movie')
  assert.ok(!movie.query.includes('4K'))
  assert.ok(!movie.query.includes('L龙'))

  const tv = fallbackIdentify({ title: '庆余年 第001集.mp4', treeKind: 'video' })
  assert.equal(tv.mediaType, 'tv')
  assert.ok(!tv.query.includes('第001集'))
})
