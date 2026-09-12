/**
 * 最简试卷切题器：把「整张试卷文本」切成单题
 *
 * 规则（demo 最小可行版）：
 * 1. 「参考答案」之后视为答案区，之前的文本按大题分节
 * 2. 大题 = 中文数字编号（一、二、…），节标题推断题型
 * 3. 小题 = 阿拉伯数字编号（1、 2． 3.），逐题切出题干
 * 4. 选择题从题干尾部提取 A/B/C/D 选项
 * 5. 答案区按题号顺序与题目配对
 *
 * 已知损耗（正式版需要规则细化 + LLM 兜底）：
 * - 数学分数以 HTML 上标形式存在时会被展平成「34」这种伪数字
 * - 图形/表格题的图片描述信息丢失（需保留图片 URL，正式版要存）
 * - 跨行题干（材料题、阅读理解）切分会偏碎
 */

import { createHash } from 'node:crypto'
import type { CrawledQuestion } from './questionSchema'

/** 从大题节标题推断题型 */
function inferType(sectionTitle: string): string {
  if (/填空/.test(sectionTitle)) return '填空'
  if (/选择/.test(sectionTitle)) return '选择'
  if (/判断/.test(sectionTitle)) return '判断'
  if (/解答|计算|应用|简答|操作|作图|作文|阅读/.test(sectionTitle)) return '解答'
  return '未知'
}

/** 从题干尾部提取选择题选项，返回 (题干, 选项[]) */
function splitOptions(stem: string): [string, string[] | undefined] {
  const re = /([A-D])[．.、]\s*([^A-D．.、]{1,40})/g
  const found: string[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(stem))) found.push(`${m[1]}.${m[2].trim()}`)
  // 至少出现 2 个 A-D 选项才认为是选择题，且必须包含 A（防「3.14」这类误伤）
  if (found.length >= 2 && found[0].startsWith('A')) {
    const cleaned = stem.slice(0, stem.indexOf(found[0])).trim()
    return [cleaned, found]
  }
  return [stem, undefined]
}

/** 题干归一化 hash（去重键） */
export function stemHash(stem: string): string {
  return createHash('md5').update(stem.replace(/\s+/g, '').slice(0, 300)).digest('hex')
}

/** 中文数字大题编号分割（一、二、…十二）；标题行里混进的小题编号处截断标题 */
function splitSections(body: string): { title: string; text: string }[] {
  const marks = [...body.matchAll(/(?:^|\n)\s*([一二三四五六七八九十]{1,2})、\s*([^\n]{0,30})/g)]
  const sections: { title: string; text: string }[] = []
  for (let i = 0; i < marks.length; i++) {
    const lineText = marks[i][2]
    const cut = lineText.search(/\d{1,2}[、．.]/)
    const title = (cut >= 0 ? lineText.slice(0, cut) : lineText).trim()
    const textStart = marks[i].index! + marks[i][0].length - lineText.length + (cut >= 0 ? cut : lineText.length)
    const textEnd = i + 1 < marks.length ? marks[i + 1].index! : body.length
    const text = body.slice(textStart, textEnd).trim()
    if (text) sections.push({ title, text })
  }
  // 整篇没有大题结构：当单节处理
  if (sections.length === 0) sections.push({ title: '', text: body.trim() })
  return sections
}

/** 节内按小题编号切题干 */
function splitItems(sectionText: string): { no: number; stem: string }[] {
  const marks = [...sectionText.matchAll(/(?:^|\s)(\d{1,2})[、．.]\s*/g)].filter(
    m => Number(m[1]) >= 1 && Number(m[1]) <= 40
  )
  const items: { no: number; stem: string }[] = []
  for (let i = 0; i < marks.length; i++) {
    const start = marks[i].index! + marks[i][0].length
    const end = i + 1 < marks.length ? marks[i + 1].index! + marks[i + 1][0].indexOf(marks[i + 1][1]) : sectionText.length
    const stem = sectionText.slice(start, end).replace(/\s+/g, ' ').trim()
    if (stem.length >= 8) items.push({ no: Number(marks[i][1]), stem })
  }
  return items
}

/**
 * 答案区按出现顺序解析成答案序列。
 * 不按题号配对：答案区的大题编号会重置（两大题都从 1 开始），按顺序消费才对得上。
 */
function parseAnswerSequence(answerText: string): string[] {
  const marks = [...answerText.matchAll(/(?:^|\s)(\d{1,2})[、．.]\s*/g)]
  const seq: string[] = []
  for (let i = 0; i < marks.length; i++) {
    const start = marks[i].index! + marks[i][0].length
    const end = i + 1 < marks.length ? marks[i + 1].index! + marks[i + 1][0].indexOf(marks[i + 1][1]) : answerText.length
    const ans = answerText.slice(start, end).replace(/\s+/g, ' ').trim()
    if (ans) seq.push(ans.slice(0, 500))
  }
  return seq
}

/**
 * 切题主入口：试卷纯文本 → 单题数组
 * source/sourceUrl/paperTitle/subject/grade 由 provider 提供
 */
export function splitPaper(
  paperText: string,
  meta: Pick<CrawledQuestion, 'source' | 'sourceUrl' | 'paperTitle' | 'subject' | 'grade'>
): CrawledQuestion[] {
  // 1. 分离答案区
  const ansMark = paperText.search(/参考答案|答案[:：]\s/)
  const body = ansMark > 0 ? paperText.slice(0, ansMark) : paperText
  const answerSeq = ansMark > 0 ? parseAnswerSequence(paperText.slice(ansMark)) : []

  // 2. 大题分节 + 小题切分，答案按题目出现顺序逐个消费
  const questions: CrawledQuestion[] = []
  for (const section of splitSections(body)) {
    for (const item of splitItems(section.text)) {
      const [cleanStem, options] = splitOptions(item.stem)
      questions.push({
        ...meta,
        no: item.no,
        questionType: inferType(section.title),
        stem: cleanStem,
        options,
        answer: answerSeq[questions.length],
        rawSection: section.title || undefined,
        contentHash: stemHash(cleanStem)
      })
    }
  }
  return questions
}
