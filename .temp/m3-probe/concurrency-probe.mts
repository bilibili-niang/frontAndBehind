/**
 * m3 网关并发上限压测 v2（2026-09-15）
 *
 * v1 缺陷：探活请求太轻（2s RTT），与审查请求（8~30s）不同量级，并发下 RTT 对比失真。
 * v2 方法：
 *   - 用审查同量级请求（长 system prompt + 要求稳定输出，模拟真实审查负载）
 *   - 每档 concurrency 路 × 2 轮（共 2N 个样本），取中位数 RTT
 *   - 判定看「单条摊薄时间」（总耗时/条数）：并发带来吞吐提升时它应下降或持平；
 *     若并发 N 的单条摊薄 > 串行基线（即没有任何吞吐收益）或成功率 <100%，判超限
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/concurrency-probe.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = 'm3'

const llm = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
)

/** 与真实审查同量级的请求负载（长 system + 结构化输出要求） */
const SYSTEM = '你是网盘资源审查员。请根据给定的资源标题与文件树统计，输出合规性判断。只输出一个 JSON 对象：{"legal":"legal|illegal|suspicious","legalConfidence":0~1,"reason":"一句话"}。判断要谨慎，宁可放过不误杀。'
const USERS = [
  '标题：星际穿越（2014） 平台：QUARK 文件树：电影.mkv [12.5GB] 字幕.srt [89KB] 海报.jpg [2MB]',
  '标题：权力的游戏 第一季 平台：ALIYUN 文件树：S01/E01-E10.mkv [每集约4GB] 封面.jpg [3MB]',
  '标题：三体 全集 平台：BAIDU 文件树：第一季/E01-E30.mp4 [每集约800MB] 简介.txt [5KB]',
  '标题：肖申克的救赎 平台：QUARK 文件树：1080P.mkv [8GB] 花絮.mp4 [1.2GB]',
  '标题：鬼灭之刃 剧场版 平台：ALIYUN 文件树：无限列车篇.mkv [6.8GB] OST.mp3 [120MB]',
  '标题：老友记 全十季 平台：BAIDU 文件树：S01-S10/E01-E24.avi [每集约350MB]'
]

interface LevelResult {
  concurrency: number
  ok: number
  total: number
  medianRttMs: number
  perItemMs: number
  errors: string[]
}

async function probeLevel(concurrency: number, rounds: number): Promise<LevelResult> {
  const rtts: number[] = []
  const errors: string[] = []
  const total = concurrency * rounds
  let ok = 0
  const levelStart = Date.now()
  for (let round = 0; round < rounds; round++) {
    const batchStart = Date.now()
    const results = await Promise.all(
      Array.from({ length: concurrency }, (_, i) =>
        (async () => {
          const start = Date.now()
          try {
            await llm.chat({ system: SYSTEM, user: USERS[(round * concurrency + i) % USERS.length], maxTokens: 2048 })
            rtts.push(Date.now() - start)
            return true
          } catch (e: any) {
            errors.push(String(e?.message || e).slice(0, 100))
            return false
          }
        })()
      )
    )
    ok += results.filter(Boolean).length
  }
  const levelMs = Date.now() - levelStart
  rtts.sort((a, b) => a - b)
  return {
    concurrency,
    ok,
    total,
    medianRttMs: rtts.length ? rtts[Math.floor(rtts.length / 2)] : 0,
    perItemMs: Math.round(levelMs / total),
    errors
  }
}

console.log('==== m3 网关并发上限压测 v2（审查同量级负载）====')
console.log('判定：单条摊薄时间（总耗时/条数）> 串行基线（无吞吐收益）或失败 → 超限\n')

const LEVELS = [6, 8, 10, 14, 18, 24]
const ROUNDS = 2
let baselinePerItem = 0
let safeLimit = 1
const healthy: string[] = []

for (const c of LEVELS) {
  const r = await probeLevel(c, ROUNDS)
  const successRate = Math.round((r.ok / r.total) * 100)
  const noGain = baselinePerItem > 0 && r.perItemMs > baselinePerItem * 0.9
  const health = r.ok === r.total && !noGain ? '健康' : noGain ? '无吞吐收益' : '有失败'
  console.log(
    `并发=${String(c).padStart(2)}  成功率=${successRate}%(${r.ok}/${r.total})  单条中位RTT=${String(r.medianRttMs).padStart(6)}ms  单条摊薄=${String(r.perItemMs).padStart(6)}ms  → ${health}`
  )
  if (r.errors.length) console.log(`   错误: ${r.errors[0]}`)
  if (health === '健康') {
    safeLimit = c
    healthy.push(String(c))
    if (c === 1) baselinePerItem = r.perItemMs
  } else {
    break
  }
  await new Promise((rr) => setTimeout(rr, 4000))
}

console.log(`\n实测并发上限: ${safeLimit} 路（健康档: ${healthy.join('→') || '仅1'}）`)
console.log(`建议 run.mts CONCURRENCY=${safeLimit}`)
