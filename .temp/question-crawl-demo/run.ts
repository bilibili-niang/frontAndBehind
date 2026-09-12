/**
 * 题目收集平台 · 爬取最小 demo 入口
 *
 * 跑什么：瑞文网 + unjs 两个真实源，各抓少量试题文章 → 切题 → 去重 → 落盘
 * 怎么跑：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/question-crawl-demo/run.ts
 * 产物：.temp/question-crawl-demo/output/questions.jsonl + summary.json
 *
 * demo 边界：每源限 8 篇、请求间隔 400ms，只验证链路不做规模爬取
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fetchHtml, sleep } from './fetcher'
import type { CrawledQuestion } from './questionSchema'
import type { QuestionProvider } from './providers/types'
import { ruiwenProvider } from './providers/ruiwenProvider'
import { unjsProvider } from './providers/unjsProvider'

/** 每源最多抓的目标文章数（demo 控制量） */
const ARTICLES_PER_SOURCE = 8
/** 请求间隔（礼貌爬取） */
const REQUEST_GAP_MS = 400

const providers: QuestionProvider[] = [ruiwenProvider, unjsProvider]

async function crawlProvider(provider: QuestionProvider): Promise<CrawledQuestion[]> {
  const questions: CrawledQuestion[] = []
  let articleCount = 0

  for (const listPage of provider.listPages) {
    if (articleCount >= ARTICLES_PER_SOURCE) break

    const listHtml = await fetchHtml(listPage)
    if (!listHtml) {
      console.log(`  [${provider.name}] 栏目不可达，跳过: ${listPage}`)
      continue
    }

    // 栏目页 → 先按标题过滤目标文章，再抓正文（省请求）
    const articles = provider.extractArticleLinks(listHtml, listPage)
    const targetArticles = articles.filter(it => provider.isTargetArticle(it.title)).slice(0, ARTICLES_PER_SOURCE - articleCount)
    console.log(`  [${provider.name}] ${listPage} → 文章 ${articles.length} 篇，目标 ${articles.filter(it => provider.isTargetArticle(it.title)).length} 篇，抓 ${targetArticles.length} 篇`)

    for (const { url: articleUrl, title } of targetArticles) {
      await sleep(REQUEST_GAP_MS)
      const html = await fetchHtml(articleUrl)
      if (!html) continue
      const parsed = provider.parseArticle(html, articleUrl)
      if (parsed.length > 0) {
        articleCount++
        console.log(`    ✓ ${title.slice(0, 30)} → ${parsed.length} 题`)
        questions.push(...parsed)
      } else {
        console.log(`    × 切题 0（正文不足或非目标）: ${title.slice(0, 24)}`)
      }
    }
  }

  return questions
}

function summarize(questions: CrawledQuestion[]) {
  const group = (key: (q: CrawledQuestion) => string) =>
    questions.reduce<Record<string, number>>((acc, q) => {
      const k = key(q)
      acc[k] = (acc[k] || 0) + 1
      return acc
    }, {})

  return {
    total: questions.length,
    bySource: group(q => q.source),
    bySubject: group(q => q.subject),
    byType: group(q => q.questionType),
    withAnswer: questions.filter(q => q.answer).length,
    withOptions: questions.filter(q => q.options?.length).length,
    uniqueStems: new Set(questions.map(q => q.contentHash)).size,
    papers: [...new Set(questions.map(q => q.sourceUrl))].length
  }
}

async function main() {
  console.log('== 题目爬取 demo 开始 ==')
  const all: CrawledQuestion[] = []
  for (const provider of providers) {
    console.log(`\n== 源: ${provider.name} ==`)
    const qs = await crawlProvider(provider)
    console.log(`  小计: ${qs.length} 题`)
    all.push(...qs)
  }

  // 全局去重（题干 hash）
  const seen = new Set<string>()
  const unique = all.filter(q => (seen.has(q.contentHash) ? false : (seen.add(q.contentHash), true)))

  // 落盘
  const outDir = fileURLToPath(new URL('./output/', import.meta.url))
  mkdirSync(outDir, { recursive: true })
  const jsonlPath = outDir + 'questions.jsonl'
  const summaryPath = outDir + 'summary.json'
  writeFileSync(jsonlPath, unique.map(q => JSON.stringify(q)).join('\n'), 'utf8')
  const summary = summarize(unique)
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8')

  console.log('\n== 结果统计 ==')
  console.log(JSON.stringify(summary, null, 2))
  console.log(`\n产物: ${jsonlPath}`)
  console.log('\n== 单题样例（前 3 条）==')
  unique.slice(0, 3).forEach((q, i) => {
    console.log(`--- 样例 ${i + 1} ---`)
    console.log(JSON.stringify(q, null, 2).slice(0, 600))
  })
}

main().catch(e => {
  console.error('demo 运行失败:', e)
  process.exit(1)
})
