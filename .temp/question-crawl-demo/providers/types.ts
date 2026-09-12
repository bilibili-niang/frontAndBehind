import type { CrawledQuestion } from '../questionSchema'

/**
 * 题目爬取源抽象（demo 版）
 * 正式版对齐 PanCrawl 的 provider 模式：注册进 registry，可按源开关/限速/告警
 */
export interface QuestionProvider {
  /** 源标识（入库 source 字段） */
  name: string
  /** 栏目页/列表页入口 */
  listPages: string[]
  /** 从栏目页 HTML 提取文章（链接 + 锚文本标题，供先过滤后抓，省请求） */
  extractArticleLinks: (listHtml: string, listPageUrl: string) => { url: string; title: string }[]
  /** 文章标题是否属于目标内容（K12 过滤） */
  isTargetArticle: (title: string) => boolean
  /** 文章正文 → 单题数组 */
  parseArticle: (html: string, articleUrl: string) => Omit<CrawledQuestion, 'contentHash'>[]
}
