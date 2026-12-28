/**
 * 同名老片年份冲突判定（纯函数，2026-12-28）
 *
 * 现象：短剧资源带现代年份（`B便衣警察2025`、`L罗密欧行动2025`），检索命中 TMDB 上同名的
 * 老片（便衣警察 1987、Romeo! 2003），于是整包资源被挂到二十年前的条目上——海报、简介、
 * 演职员全是别人的。线上抽样近 500 条 matched 里捞出 12 条这类"资源名带 2023-2026、命中
 * 年份 ≤2015"的组合。
 *
 * 口径：只有当**资源名里明确写了现代年份**（2020 及以后）且命中元数据年份与之相差 ≥5 年时
 * 才判冲突；资源名没有现代年份（老片重发、合集、无年份标题）一律放行，不拿覆盖不到的规则
 * 去动既有匹配。
 */
// 只认 2020-2039 的四位年（前后不能再接数字，避免 2048 这类分辨率/编号误命中）
const MODERN_YEAR = /(?<!\d)(20[2-3]\d)(?!\d)/g

/** 从若干文本（条目名 / 资源名 / 文件树节点名）里取最新的现代年份（2020+），没有则 null */
export function declaredModernYear(texts: Array<string | null | undefined>): number | null {
  let best: number | null = null
  for (const raw of texts ?? []) {
    const text = String(raw ?? '')
    for (const m of text.matchAll(MODERN_YEAR)) {
      const y = Number(m[1])
      if (Number.isFinite(y) && y >= 2020 && y <= 2039) best = best === null ? y : Math.max(best, y)
    }
  }
  return best
}

/** 资源名年份与命中元数据年份是否冲突（≥5 年差即视为同名老片） */
export function hasYearConflict(declaredYear: number | null, metaYear: number | null | undefined): boolean {
  if (!declaredYear || !metaYear) return false
  const y = Number(metaYear)
  if (!Number.isFinite(y) || y <= 0) return false
  return Math.abs(declaredYear - y) >= 5
}
