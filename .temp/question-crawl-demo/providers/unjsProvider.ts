/**
 * unjs 大学网 Provider（思路：学科子目录直接定位 —— /shiti/<学科>/）
 *
 * 实测特征（2026-09-12）：
 * - GBK 编码；栏目按学科分目录（/shiti/yuwen/ 实测存在）
 * - 文章链接为站内相对路径（/shiti/yuwen/20111121134907_719211.html），需补域名
 * - subject 直接取自栏目（比标题推断准）；年级仍靠标题
 */

import { fetchHtml, extractMainText, extractTitle } from '../fetcher'
import { splitPaper, stemHash } from '../questionSplitter'
import { inferGrade } from './metaInfer'
import type { QuestionProvider } from './types'

const BASE = 'https://www.unjs.com'

/** 栏目路径 → 学科（2026-09-12 实测自 /shiti/ 频道页导航） */
const SECTION_SUBJECTS: { path: string; subject: string }[] = [
  { path: '/shiti/shuxueshiti/', subject: '数学' },
  { path: '/shiti/yuwen/', subject: '语文' },
  { path: '/shiti/yingyu/', subject: '英语' },
  { path: '/shiti/wuli/', subject: '物理' },
  { path: '/shiti/huaxue/', subject: '化学' }
]

/** 学科目录本身就是定位，标题只排噪声（独立函数，避免 this 传递丢失） */
const filterByTitle = (title: string) =>
  !/高考|公务员|会计|教师|招聘|考研|托福|四级|六级|司法|导游|留学|成人|自考/.test(title)

export const unjsProvider: QuestionProvider = {
  name: 'unjs',
  listPages: SECTION_SUBJECTS.map(s => BASE + s.path),

  extractArticleLinks(listHtml) {
    // 栏目页链接是完整 URL（实测），限定学科子目录，天然排除 /gaokao/shiti/ 等子站
    const items = [...listHtml.matchAll(
      new RegExp(`href="(https:\\/\\/www\\.unjs\\.com\\/shiti\\/(?:${SECTION_SUBJECTS.map(s => s.path.split('/')[2]).join('|')})\\/\\d+_\\d+\\.s?html)"[^>]*>([^<]{6,60})<`, 'g')
    )].map(m => ({ url: m[1], title: m[2].trim() }))
    const seen = new Set<string>()
    return items.filter(it => (seen.has(it.url) ? false : (seen.add(it.url), true)))
  },

  isTargetArticle: filterByTitle,

  parseArticle(html, articleUrl) {
    const paperTitle = extractTitle(html)
    if (!filterByTitle(paperTitle)) return []
    const { text } = extractMainText(html)
    if (text.length < 200) return []
    // 从文章 URL 还原栏目学科
    const section = SECTION_SUBJECTS.find(s => articleUrl.includes(s.path))
    const subject = section?.subject || '未知'
    return splitPaper(text, {
      source: 'unjs',
      sourceUrl: articleUrl,
      paperTitle,
      subject,
      grade: inferGrade(paperTitle)
    }).map(q => ({ ...q, contentHash: stemHash(q.stem) }))
  }
}
