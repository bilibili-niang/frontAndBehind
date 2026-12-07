/**
 * 可恢复 notFound 判定（2026-12-07 作品未识别治理）
 *
 * 背景：富化链路曾用弱清洗 cleanName 生成查询词，技术词/站点水印/HTML 实体
 * 没剥干净 → 整串送 TMDB 必空 → 条目创建即 notFound 且永不重搜（24,372 条）。
 * P0 已修清洗，本模块识别"当年被弱清洗坑、现在强清洗能救"的存量条目，
 * 供管理端精准重刮（禁止全量 24k 重搜打爆搜索源）。
 *
 * 判定（保守，宁可漏不可错）：
 * 1. 强清洗后查询词有效（≥2 CJK 或 ≥4 拉丁）；
 * 2. 强清洗确实改变了标题（说明原题带噪声——这是受害者的特征）；
 * 3. 清洗结果不能过短（防「2012」这类纯数字被误判可恢复）。
 */
import { cleanSearchQuery } from '@/service/Share/ItemAutoMatchService/cleanTitle'

export interface RecoverableResult {
  recoverable: boolean
  cleanedTitle: string
  reason: string
}

/** 查询词有效性：≥2 CJK 或 ≥4 拉丁（与 ItemAutoMatchService.queryValid 同口径） */
function hasSearchSignal(q: string): boolean {
  const cjk = (q.match(/[\u4e00-\u9fff]/g) ?? []).length
  const latin = (q.match(/[A-Za-z]/g) ?? []).length
  return cjk >= 2 || latin >= 4
}

export function analyzeRecoverable(title: string): RecoverableResult {
  const raw = String(title ?? '')
  const cleaned = cleanSearchQuery(raw)
  if (!cleaned) return { recoverable: false, cleanedTitle: '', reason: '清洗后为空' }
  if (!hasSearchSignal(cleaned)) return { recoverable: false, cleanedTitle: cleaned, reason: '清洗后无有效搜索信号' }
  if (cleaned === raw.trim()) return { recoverable: false, cleanedTitle: cleaned, reason: '标题无噪声，非弱清洗受害者' }
  if (cleaned.length < 2) return { recoverable: false, cleanedTitle: cleaned, reason: '清洗结果过短' }
  return { recoverable: true, cleanedTitle: cleaned, reason: '标题含可剥离噪声' }
}

/** 是否为可恢复的 notFound（管理端批量重刮的筛选谓词） */
export function isRecoverableNotFound(title: string): boolean {
  return analyzeRecoverable(title).recoverable
}
