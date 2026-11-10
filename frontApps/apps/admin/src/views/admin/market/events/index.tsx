/**
 * 事件影响时间轴页（/admin/market/events，2026-11-10 盘中事件关联分析需求）
 * 自绘时间轴（analyzedAt 倒序）：事件标题 + 方向色块（利好红/利空绿/中性灰）+ 影响级别 +
 * 关联板块/标的原文 + 关联标的当日涨跌快照 + LLM 分析。筛选：日期/级别/方向；分页。
 */
import { defineComponent, onMounted, ref } from 'vue'
import { Button, DatePicker, Empty, Select, Spin, Tag } from '@pkg/ui'
import { reqResolve } from '@pkg/utils'
import request from '@/api/request'
import type { RouteMeta } from '@/router/routeMeta'
import { changeColor, changeText } from '@/constants/market'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '事件时间轴',
  order: 46,
  requiresAuth: true,
  role: 'admin'
}

interface EventImpactRow {
  id: number
  tradeDate: string
  analyzedAt: string
  impact: string
  direction: string
  targets: string[]
  events: string[]
  targetsSnapshot: Array<{ symbol: string; name: string; changePct: number | null }> | null
  analysis: string | null
}

const IMPACT_META: Record<string, { label: string; color: string }> = {
  high: { label: '高影响', color: '#f5222d' },
  medium: { label: '中影响', color: '#fa8c16' },
  low: { label: '低影响', color: '#8c8c8c' }
}

const DIRECTION_COLOR: Record<string, string> = {
  利好: '#f5222d',
  利空: '#52c41a',
  中性: '#8c8c8c'
}

/** 北京墙钟今天（YYYY-MM-DD），与后端 tradeDate 口径一致 */
const todayBeijing = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)

const fmtTime = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

export default defineComponent({
  name: 'MarketEventTimeline',
  setup() {
    const date = ref(todayBeijing())
    const impact = ref('')
    const direction = ref('')
    const loading = ref(false)
    const rows = ref<EventImpactRow[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = 50

    const load = async () => {
      loading.value = true
      try {
        const res = await reqResolve(
          request.get('/api/market/events', {
            params: { date: date.value || undefined, impact: impact.value || undefined, direction: direction.value || undefined, current: current.value, size }
          })
        )
        if (res?.isSuccess()) {
          rows.value = res.getData().records ?? []
          total.value = res.getData().total ?? 0
        }
      } finally {
        loading.value = false
      }
    }

    onMounted(load)

    return () => (
      <div class="event-timeline">
        <div class="event-timeline__filters">
          <DatePicker
            class="event-timeline__control"
            value={date.value || undefined}
            valueFormat="YYYY-MM-DD"
            placeholder="选择交易日"
            allowClear
            onChange={(v: string) => { date.value = v ?? ''; current.value = 1; load() }}
          />
          <Select
            class="event-timeline__control"
            value={impact.value || undefined}
            placeholder="全部级别"
            allowClear
            onChange={(v: string) => { impact.value = v ?? ''; current.value = 1; load() }}
            options={[
              { value: 'high', label: '高影响' },
              { value: 'medium', label: '中影响' },
              { value: 'low', label: '低影响' }
            ]}
          />
          <Select
            class="event-timeline__control"
            value={direction.value || undefined}
            placeholder="全部方向"
            allowClear
            onChange={(v: string) => { direction.value = v ?? ''; current.value = 1; load() }}
            options={[
              { value: '利好', label: '利好' },
              { value: '利空', label: '利空' },
              { value: '中性', label: '中性' }
            ]}
          />
          <Button size="small" onClick={() => load()}>刷新</Button>
          <span class="event-timeline__total">共 {total.value} 组</span>
        </div>

        {loading.value ? (
          <div class="event-timeline__loading"><Spin /></div>
        ) : rows.value.length === 0 ? (
          <Empty description="该筛选条件下暂无事件记录（盘中事件链每小时自动分析一轮）" />
        ) : (
          <div class="event-timeline__axis">
            {rows.value.map(row => {
              const impactMeta = IMPACT_META[row.impact] ?? { label: row.impact, color: '#8c8c8c' }
              const dirColor = DIRECTION_COLOR[row.direction] ?? '#8c8c8c'
              return (
                <div key={row.id} class="event-timeline__item">
                  <div class="event-timeline__time">{fmtTime(row.analyzedAt)}</div>
                  <div class="event-timeline__dot" style={{ background: impactMeta.color }} />
                  <div class="event-timeline__card" style={{ borderLeftColor: dirColor }}>
                    <div class="event-timeline__card-head">
                      <Tag color={dirColor === '#8c8c8c' ? 'default' : row.direction === '利好' ? 'danger' : 'success'}>{row.direction}</Tag>
                      <span class="event-timeline__impact" style={{ color: impactMeta.color }}>{impactMeta.label}</span>
                      <span class="event-timeline__targets">{(row.targets ?? []).join('、')}</span>
                    </div>
                    <div class="event-timeline__analysis">{row.analysis}</div>
                    <div class="event-timeline__events">
                      {(row.events ?? []).map(t => <div key={t} class="event-timeline__event">· {t}</div>)}
                    </div>
                    {(row.targetsSnapshot ?? []).length > 0 && (
                      <div class="event-timeline__snap">
                        {(row.targetsSnapshot ?? []).map(s => (
                          <span key={s.symbol} class="event-timeline__snap-item">
                            {s.symbol} {s.name} <b style={{ color: changeColor(s.changePct) }}>{changeText(s.changePct)}</b>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
            <div class="event-timeline__pager">
              <Button size="small" disabled={current.value <= 1} onClick={() => { current.value -= 1; load() }}>上一页</Button>
              <span class="event-timeline__pager-info">第 {current.value} 页</span>
              <Button size="small" disabled={current.value * size >= total.value} onClick={() => { current.value += 1; load() }}>下一页</Button>
            </div>
          </div>
        )}
      </div>
    )
  }
})
