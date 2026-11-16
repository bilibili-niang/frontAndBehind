/**
 * 市场自选页（/admin/market/watch，2026-11-10 移动端加关注需求；同日迁入管理后台结构）
 * 功能：搜索基金 → 一键关注（写入订阅配置 pan_market 方向 watched=true）→
 * 关注清单实时涨跌（腾讯批量报价，30s 轮询）→ 点开持仓穿透（季报前十大 + 持仓股当日表现）。
 * 关注标的自动进入：盘中采集（pull useSubscription 动态口径）+ 异动敏感告警 + 研判 prompt 关注清单
 * （{{holdings.watchedText}} 动态引用）。写作口径为全局订阅配置（个人工具单管理员场景）。
 */
import { computed, defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Button, Drawer, Empty, Input, Spin, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import {
  getSubscription,
  putSubscription,
  searchSymbols,
  fetchSymbolQuote,
  fetchSymbolHoldings,
  fetchEventImpacts,
  type SymbolCandidate,
  type MarketSubscription,
  type MarketSymbol,
  type SymbolQuote,
  type FundHoldings,
  type EventImpactRow,
} from '@/api/market'
import { changeTone, changeText, symbolTypeOf } from '@/constants/market'
import SymbolTrendPopover from '../components/SymbolTrendPopover'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '市场自选',
  order: 10,
  requiresAuth: true,
  role: 'admin'
}

/** 6 位基金代码 → tencent/sina 行情代码（5/6 开头 sh，其余 sz） */
const toQuoteCode = (code: string) => (['5', '6'].includes(code[0]) ? 'sh' + code : 'sz' + code)

export default defineComponent({
  name: 'MarketWatch',
  setup() {
    const loading = ref(true)
    const subscription = ref<MarketSubscription | null>(null)
    const searchKeyword = ref('')
    const searching = ref(false)
    const candidates = ref<SymbolCandidate[]>([])
    const quotes = ref<SymbolQuote[]>([])
    const quoteTimer = ref<ReturnType<typeof setInterval> | null>(null)
    const holdingsOpen = ref<string | null>(null)
    const holdingsLoading = ref(false)
    const holdings = ref<FundHoldings | null>(null)
    const saving = ref(false)

    /** 全部方向 watched 标的聚合（去重，带方向标签）——关注是全局语义，不限于单一方向池 */
    const watchedList = computed(() => {
      const seen = new Map<string, MarketSymbol & { directionKey: string; directionLabel: string }>()
      for (const d of subscription.value?.directions ?? []) {
        for (const s of d.symbols ?? []) {
          if (!s.watched) continue
          if (seen.has(s.code)) continue
          seen.set(s.code, { ...s, directionKey: d.key, directionLabel: d.label ?? d.key })
        }
      }
      return [...seen.values()]
    })
    const quoteByCode = computed(() => new Map(quotes.value.map(q => [q.symbol.replace(/^(sh|sz|bj)/i, ''), q])))

    const loadSubscription = async () => {
      const res = await getSubscription()
      if (res?.isSuccess()) subscription.value = res.getData()
    }

    const refreshQuotes = async () => {
      const codes = watchedList.value.map(s => s.code).filter(c => /^\d{6}$/.test(c))
      if (!codes.length) return
      const res = await fetchSymbolQuote(codes.map(toQuoteCode))
      if (res?.isSuccess()) quotes.value = res.getData() ?? []
    }

    onMounted(async () => {
      await loadSubscription()
      await refreshQuotes()
      loading.value = false
      quoteTimer.value = setInterval(refreshQuotes, 30_000)
    })
    onBeforeUnmount(() => {
      if (quoteTimer.value) clearInterval(quoteTimer.value)
    })

    let searchTimer: ReturnType<typeof setTimeout> | null = null
    const onSearchInput = (value: string) => {
      searchKeyword.value = value
      if (searchTimer) clearTimeout(searchTimer)
      if (!value.trim()) {
        candidates.value = []
        return
      }
      searchTimer = setTimeout(async () => {
        searching.value = true
        const res = await searchSymbols(value.trim())
        searching.value = false
        if (res?.isSuccess()) candidates.value = res.getData() ?? []
      }, 300)
    }

    const isWatched = (code: string) => watchedList.value.some(s => s.code === code)

    const toggleWatch = async (candidate: SymbolCandidate) => {
      if (!subscription.value || saving.value) return
      saving.value = true
      try {
        const sub: MarketSubscription = JSON.parse(JSON.stringify(subscription.value))
        if (isWatched(candidate.code)) {
          // 全局取消：清除所有方向中该标的的 watched
          for (const d of sub.directions) {
            for (const s of d.symbols ?? []) {
              if (s.code === candidate.code) s.watched = false
            }
          }
        } else {
          // 新关注：统一写入 pan_market（全景池被盘中采集+异动监控全覆盖，不污染精选池语义）
          let pan = sub.directions.find(d => d.key === 'pan_market')
          if (!pan) {
            pan = { key: 'pan_market', label: '全市场ETF', benchmark: '', enabled: true, symbols: [], quoteSources: [], newsSources: [] }
            sub.directions.push(pan)
          }
          pan.symbols = pan.symbols ?? []
          const existing = pan.symbols.find(s => s.code === candidate.code)
          if (existing) {
            existing.watched = true
          } else {
            // #10：type 按候选推导（原硬编码 etf——股票被当 ETF 进持仓穿透白名单）
            pan.symbols.unshift({ code: candidate.code, name: candidate.name, type: symbolTypeOf(candidate.code, candidate.category), watched: true })
          }
        }
        const res = await putSubscription(sub)
        if (res?.isSuccess()) {
          subscription.value = res.getData() ?? sub
          candidates.value = []
          searchKeyword.value = ''
          await refreshQuotes()
        }
      } finally {
        saving.value = false
      }
    }

    const toggleHoldings = async (code: string) => {
      if (holdingsOpen.value === code) {
        holdingsOpen.value = null
        holdings.value = null
        return
      }
      holdingsOpen.value = code
      holdingsLoading.value = true
      holdings.value = null
      const res = await fetchSymbolHoldings(code)
      holdingsLoading.value = false
      if (res?.isSuccess()) holdings.value = res.getData()
    }

    // ---------- B2 标的事件回顾抽屉（2026-11-11） ----------
    const eventsOpen = ref(false)
    const eventsLoading = ref(false)
    const eventsRows = ref<EventImpactRow[]>([])
    const eventsSymbol = ref<{ code: string; name: string }>({ code: '', name: '' })

    const toggleEvents = async (code: string, name: string) => {
      if (eventsOpen.value && eventsSymbol.value.code === code) {
        eventsOpen.value = false
        return
      }
      eventsSymbol.value = { code, name }
      eventsOpen.value = true
      eventsLoading.value = true
      const res = await fetchEventImpacts({ symbol: code, current: 1, size: 50 })
      eventsLoading.value = false
      eventsRows.value = res?.isSuccess() ? res.getData()?.records ?? [] : []
    }

    /** 抽屉事件行时间（analyzedAt 出口 UTC ISO → 北京墙钟，与时间轴页 fmtTime 同口径） */
    const fmtDrawerTime = (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ')
    }

    return () => (
      <div class="ice-market-watch">
        <div class="ice-market-watch__bar">
          <Input
            class="ice-market-watch__search"
            placeholder="输入基金名称或代码搜索并关注"
            value={searchKeyword.value}
            onInput={(e: Event) => onSearchInput((e.target as HTMLInputElement).value)}
            allowClear
          />
          <span class="ice-market-watch__hint">
            关注标的自动进入：盘中采集 + 异动敏感告警（±1.5%）+ 研判邮件重点分析
          </span>
        </div>

        {candidates.value.length > 0 && (
          <div class="ice-market-watch__candidates">
            {candidates.value.map(c => (
              <div key={c.code} class="ice-market-watch__candidate">
                <div class="ice-market-watch__candidate-info">
                  <span class="ice-market-watch__candidate-name">{c.name}</span>
                  <span class="ice-market-watch__candidate-code">{c.code}</span>
                </div>
                <Button size="small" type={isWatched(c.code) ? 'default' : 'primary'} disabled={saving.value} onClick={() => toggleWatch(c)}>
                  {isWatched(c.code) ? '取消关注' : '+ 关注'}
                </Button>
              </div>
            ))}
          </div>
        )}

        {loading.value ? (
          <div class="ice-market-watch__loading"><Spin /></div>
        ) : watchedList.value.length === 0 ? (
          <Empty description="暂无关注标的，搜索并关注你的第一只基金" />
        ) : (
          <div class="ice-market-watch__list">
            {watchedList.value.map(s => {
              const quote = quoteByCode.value.get(s.code)
              return (
                <div key={s.code + s.directionKey} class="ice-market-watch__card">
                  <div class="ice-market-watch__card-head" onClick={() => toggleHoldings(s.code)}>
                    <div class="ice-market-watch__card-name">
                      {/* 2026-11-11 悬浮窗：点击名称看多区间涨跌（click 触发；stop 冒泡防误开持仓） */}
                      <SymbolTrendPopover symbol={s.code} name={s.name ?? ''} trigger="click">
                        <span onClick={(e: Event) => e.stopPropagation()}>{s.name ?? s.code}</span>
                      </SymbolTrendPopover>
                      <span class="ice-market-watch__card-code">
                        {s.code}
                        <Tag class="ice-market-watch__card-dir">{s.directionLabel}</Tag>
                      </span>
                    </div>
                    <div class="ice-market-watch__card-quote" data-change={changeTone(quote?.changePct ?? null)}>
                      <span class="ice-market-watch__card-price">{quote ? quote.price.toFixed(3) : '--'}</span>
                      <span class="ice-market-watch__card-pct">{quote ? changeText(quote.changePct) : '--'}</span>
                    </div>
                  </div>
                  {holdingsOpen.value === s.code && (
                    <div class="ice-market-watch__holdings">
                      {holdingsLoading.value ? (
                        <div class="ice-market-watch__loading"><Spin size={16} /></div>
                      ) : holdings.value && s.code === holdings.value.code ? (
                        <>
                          <div class="ice-market-watch__holdings-meta">
                            {holdings.value.name} · {holdings.value.reportDate ?? '未知报告期'} 前十大持仓
                          </div>
                          <div class="ice-market-watch__holdings-row ice-market-watch__holdings-row--head">
                            <span>股票</span><span>占净值</span><span>当日</span>
                          </div>
                          {holdings.value.holdings.map(h => (
                            <div key={h.code} class="ice-market-watch__holdings-row">
                              <span>{h.name}</span>
                              <span>{h.ratioPct === null ? '--' : h.ratioPct + '%'}</span>
                              <span data-change={changeTone(h.changePct)}>{changeText(h.changePct)}</span>
                            </div>
                          ))}
                          <div class="ice-market-watch__holdings-note">季报披露口径，有滞后；仅供研判参考</div>
                        </>
                      ) : (
                        <Empty description="该标的无股票持仓披露（债券/货币类不适用）" />
                      )}
                    </div>
                  )}
                  <div class="ice-market-watch__card-foot">
                    <Button size="small" onClick={() => toggleHoldings(s.code)}>
                      {holdingsOpen.value === s.code ? '收起持仓' : '持仓穿透'}
                    </Button>
                    <Button size="small" type="text" onClick={() => toggleEvents(s.code, s.name ?? s.code)}>
                      事件回顾
                    </Button>
                    <Button size="small" type="text" danger disabled={saving.value} onClick={() => toggleWatch({ code: s.code, name: s.name ?? s.code, company: null, manager: null, category: null, jp: null })}>
                      取消关注
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <Drawer
          title={`${eventsSymbol.value.name}（${eventsSymbol.value.code}）事件回顾`}
          open={eventsOpen.value}
          onClose={() => { eventsOpen.value = false }}
          width={typeof window !== 'undefined' && window.innerWidth < 768 ? '90%' : 420}
        >
          {eventsLoading.value ? (
            <div class="ice-market-watch__loading"><Spin /></div>
          ) : eventsRows.value.length === 0 ? (
            <Empty description="近 90 天没有关联该标的的事件判定" />
          ) : (
            <div class="ice-market-watch__events">
              {eventsRows.value.map(row => (
                <div key={row.id} class="ice-market-watch__event-item">
                  <div class="ice-market-watch__event-head">
                    <span class="ice-market-watch__event-time">{fmtDrawerTime(row.analyzedAt)}</span>
                    <Tag color={row.direction === '中性' ? 'default' : row.direction === '利好' ? 'error' : 'success'}>{row.direction}</Tag>
                    <span class="ice-market-watch__event-impact">{row.impact === 'high' ? '高影响' : row.impact === 'medium' ? '中影响' : '低影响'}</span>
                  </div>
                  <div class="ice-market-watch__event-analysis">{row.analysis}</div>
                  {(row.targetsSnapshot ?? []).some(s => s.symbol === eventsSymbol.value.code) && (
                    <div class="ice-market-watch__event-snap">
                      当日 {changeText(row.targetsSnapshot!.find(s => s.symbol === eventsSymbol.value.code)!.changePct)}
                    </div>
                  )}
                </div>
              ))}
              <div class="ice-market-watch__events-note">复盘归因 · 非因果证明 · 仅供参考</div>
            </div>
          )}
        </Drawer>
      </div>
    )
  }
})
