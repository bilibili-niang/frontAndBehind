/**
 * 题目统一数据结构（demo 版）
 *
 * 正式版入库时的对应关系（建议）：
 * - source/sourceUrl   → 溯源字段（爬取源、原文章链接）
 * - subject/grade/type → 维度字段（学科/学段/题型），支持 tab 页筛选
 * - stem/options/answer/analysis → 内容字段
 * - contentHash        → 去重键（题干归一化后的 hash）
 */

export interface CrawledQuestion {
  /** 爬取源标识：ruiwen | unjs */
  source: string
  /** 来源文章 URL（溯源 + 增量爬取幂等键的一部分） */
  sourceUrl: string
  /** 来源文章标题（试卷标题） */
  paperTitle: string
  /** 学科：数学/语文/英语/物理/化学/未知 */
  subject: string
  /** 学段年级：小学三年级/七年级/初中/未知 */
  grade: string
  /** 题型：填空/选择/判断/解答/未知（从大题标题推断） */
  questionType: string
  /** 题干 */
  stem: string
  /** 选择题选项（能提取则填） */
  options?: string[]
  /** 答案（源文答案段按题号配对，配不上则缺省） */
  answer?: string
  /** 题号（试卷内） */
  no: number
  /** 所在大题标题，如「一、填空题（每题3分）」 */
  rawSection?: string
  /** 题干归一化 hash（去重键，正式版入库时计算） */
  contentHash: string
}
