/**
 * 从文章标题推断学科/学段年级（demo 关键词版）
 * 正式版可升级：标题置信度低时用题干关键词二次推断，或上 LLM 分类
 */

const SUBJECT_KEYWORDS: [string, RegExp][] = [
  ['数学', /数学|算术|奥数/],
  ['语文', /语文|阅读|作文|古诗|文言文/],
  ['英语', /英语|English/i],
  ['物理', /物理/],
  ['化学', /化学/],
  ['政治', /政治|道德与法治/],
  ['历史', /历史/],
  ['地理', /地理/],
  ['生物', /生物/]
]

const GRADE_KEYWORDS: [string, RegExp][] = [
  ['小学一年级', /小学一年级|(?:^|[^\d])一年级/],
  ['小学二年级', /小学二年级|(?:^|[^\d])二年级/],
  ['小学三年级', /小学三年级|(?:^|[^\d])三年级/],
  ['小学四年级', /小学四年级|(?:^|[^\d])四年级/],
  ['小学五年级', /小学五年级|(?:^|[^\d])五年级/],
  ['小学六年级', /小学六年级|(?:^|[^\d])六年级/],
  ['七年级', /七年级|初一|初中一年级/],
  ['八年级', /八年级|初二|初中二年级/],
  ['九年级', /九年级|初三|初中三年级/]
]

export function inferSubject(title: string): string {
  for (const [subject, re] of SUBJECT_KEYWORDS) if (re.test(title)) return subject
  return '未知'
}

export function inferGrade(title: string): string {
  for (const [grade, re] of GRADE_KEYWORDS) if (re.test(title)) return grade
  if (/小学|小考/.test(title)) return '小学'
  if (/初中|中考/.test(title)) return '初中'
  return '未知'
}

/** K12 目标文章过滤：命中目标关键词，且不命中非 K12 噪声 */
const TARGET_RE = /小学|初中|一年级|二年级|三年级|四年级|五年级|六年级|七年级|八年级|九年级|单元|期末|期中|月考|中考试题|测试题|试卷|练习题/
const NOISE_RE = /高考|公务员|会计|教师|招聘|事业单位|执业|建筑|人力资源|银行|司法|考研|托福|四级|六级|医学|护士|导游|留学|成人|自考|秘书|驾照|营销|管理学|经济学|金融|审计|大学|公共关系|礼仪/

export function isK12Article(title: string): boolean {
  return TARGET_RE.test(title) && !NOISE_RE.test(title)
}
