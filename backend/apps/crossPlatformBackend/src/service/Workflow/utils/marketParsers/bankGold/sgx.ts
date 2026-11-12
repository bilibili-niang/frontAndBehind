/**
 * 上海黄金交易所现货行情 prober（黄金行情监听 M1，.docs/11-12/黄金行情监听需求.md）
 *
 * 数据源 = 东财 push2 公开接口 m:118 板块（上金所现货 21 品种，2026-11-12 实测拉通）：
 * - 列表 https://push2.eastmoney.com/api/qt/clist/get?fs=m:118&fields=f12,f14,f2,f3,f4,f18
 *   f12=品种代码(AU9999) f14=名称(黄金9999) f2=最新价×100 f3=涨跌幅×100 f4=涨跌额×100 f18=昨收×100
 * - eastmoney 已是行情源之一（MarketService quoteSources），push2 API 家族稳定性最好
 * 仅保留「黄金」品种（白银/铂金不进本需求口径）。
 */
import { info } from '@/config/log4j'

const CLIST_URL = 'https://push2.eastmoney.com/api/qt/clist/get'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

/** 归一后的黄金行情行（service upsert 消费） */
export interface NormalizedGoldQuote {
  sourceType: 'sgx' | 'bank'
  sourceId: string
  productName: string | null
  latestPrice: number | null
  buyPrice: number | null
  sellPrice: number | null
  prevClose: number | null
  changeAmt: number | null
  changePct: number | null
  /** push2 无交易日字段，抓取日即交易日（盘中抓取=当日，盘后抓取=当日收盘态；北京墙钟口径） */
  tradeDate: string
  extra: any
}

/** push2 价格字段为 ×100 整数（85133 → 851.33），除以 100 归一 */
const scale = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) && n !== 0 ? n / 100 : null
}

/** 北京墙钟日期（与 market 域口径一致，不做 UTC 换算） */
export const todayBeijing = (): string => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)

export async function fetchSgxGoldQuotes(): Promise<{ quotes: NormalizedGoldQuote[] }> {
  const url = `${CLIST_URL}?pn=1&pz=50&fs=${encodeURIComponent('m:118')}&fields=f12,f14,f2,f3,f4,f18`
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://quote.eastmoney.com/' } })
  if (!res.ok) throw new Error(`push2 clist HTTP ${res.status}`)
  const json: any = await res.json()
  // diff 是对象形态 {0:{...},1:{...}}（非数组），Object.values 归一
  const diff: any[] = Object.values(json?.data?.diff ?? {})
  if (!diff.length) throw new Error('push2 clist 空数据（data.diff 无行）')

  const tradeDate = todayBeijing()
  const quotes: NormalizedGoldQuote[] = diff
    .filter((d: any) => typeof d.f14 === 'string' && d.f14.includes('黄金'))
    .map((d: any) => ({
      sourceType: 'sgx' as const,
      sourceId: String(d.f12),
      productName: String(d.f14),
      latestPrice: scale(d.f2),
      buyPrice: null,
      sellPrice: null,
      prevClose: scale(d.f18),
      changeAmt: scale(d.f4),
      changePct: scale(d.f3),
      tradeDate,
      extra: { raw: { f12: d.f12, f14: d.f14 } }
    }))
  if (!quotes.length) throw new Error('push2 clist 无「黄金」品种（源结构可能变动）')
  info(`[goldProber/sgx] 拉取 ${quotes.length} 个上金所黄金品种`)
  return { quotes }
}

/** 美元背景（黄金研判/日报的锚定输入；100.UDI 实测拉通——美债收益率 push2 无此形态，备案） */
export interface UsdContext {
  latest: number
  prevClose: number
  changePct: number
}

export async function fetchUsdContext(): Promise<UsdContext> {
  const url = 'https://push2.eastmoney.com/api/qt/stock/get?secid=100.UDI&fields=f43,f57,f58,f60'
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://quote.eastmoney.com/' } })
  if (!res.ok) throw new Error(`push2 stock HTTP ${res.status}`)
  const json: any = await res.json()
  const d = json?.data
  const latest = scale(d?.f43)
  const prevClose = scale(d?.f60)
  if (latest === null || prevClose === null || !prevClose) throw new Error('美元指数数据缺失（100.UDI 形态变动）')
  return { latest, prevClose, changePct: Number((((latest - prevClose) / prevClose) * 100).toFixed(2)) }
}
