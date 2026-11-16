/**
 * 北京墙钟日期工具（2026-11-16 审查修复 #4，纯函数零依赖）
 *
 * 背景：marketNewsBatchAnalysis 原以「当日无行情快照 = 非交易日」降级，
 * 但首采在 10:00（def42 `0 10,11,14,21`）——每个交易日 8:00~9:59 的批次
 * 被误判非交易日，判定整体降 low、high 不发邮件（早盘高价值新闻被降级）。
 * 改为按北京墙钟周末判定：周末批次维持降级，交易日早盘照常研判
 * （无快照时走「当日暂无关注标的快照」既有分支）。
 *
 * ⚠️ 日期串取星期的坑：`new Date('YYYY-MM-DDT00:00:00+08:00').getUTCDay()`
 * 读到的是 UTC 时刻的星期（北京周一凌晨 = UTC 周日）——必须取该日历日本身，
 * 用正午 UTC 锚定（`T12:00:00Z` 落在同一日历日，getUTCDay 即北京星期）。
 */

/** YYYY-MM-DD（北京墙钟日期串）是否为周六/周日 */
export const isBeijingWeekend = (dateStr: string): boolean => {
  const day = new Date(`${dateStr}T12:00:00Z`).getUTCDay()
  return day === 0 || day === 6
}
