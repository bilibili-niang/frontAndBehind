/**
 * 瑞文网 Provider（思路：大杂烩试题频道 + 标题关键词过滤定位 K12 文章）
 *
 * 实测特征（2026-09-12）：
 * - GBK 编码；栏目页文章链接是完整 URL（https://www.ruiwen.com/shiti/xxxx.html）
 * - 文章正文 = 整张试卷纯文本，无独立学科列表页，靠标题过滤
 */

import { fetchHtml, extractMainText, extractTitle } from '../fetcher'
import { splitPaper, stemHash } from '../questionSplitter'
import { inferSubject, inferGrade, isK12Article } from './metaInfer'
import type { QuestionProvider } from './types'

export const ruiwenProvider: QuestionProvider = {
  name: 'ruiwen',
  listPages: ['https://www.ruiwen.com/shiti/', 'https://www.ruiwen.com/shitidaan/'],

  extractArticleLinks(listHtml) {
    // 锚文本即文章标题，先过滤后抓
    const items = [...listHtml.matchAll(
      /href="(https:\/\/www\.ruiwen\.com\/(?:shiti|shitidaan|kaoshishiti)\/\d+\.html)"[^>]*>([^<]{6,60})</g
    )].map(m => ({ url: m[1], title: m[2].trim() }))
    const seen = new Set<string>()
    return items.filter(it => (seen.has(it.url) ? false : (seen.add(it.url), true)))
  },

  isTargetArticle: isK12Article,

  parseArticle(html, articleUrl) {
    const paperTitle = extractTitle(html)
    if (!isK12Article(paperTitle)) return []
    const { text } = extractMainText(html)
    if (text.length < 200) return []
    return splitPaper(text, {
      source: 'ruiwen',
      sourceUrl: articleUrl,
      paperTitle,
      subject: inferSubject(paperTitle),
      grade: inferGrade(paperTitle)
    }).map(q => ({ ...q, contentHash: stemHash(q.stem) }))
  }
}
