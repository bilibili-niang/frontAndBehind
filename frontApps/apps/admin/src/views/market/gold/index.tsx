/**
 * 黄金行情页（黄金行情监听 M1，.docs/11-12/黄金行情监听需求.md）
 *
 * 三段布局：当日快照表（上金所品种，M2 追加银行口径）+ 单品种历史走势 + 阈值异动记录。
 * 快照/异动为小表非分页契约，走普通 Table（market/symbols 边界先例）；走势单品种单线。
 * 「刷新行情」手动触发 pull（入库 + 阈值判定），固定 key 复用同一 toast（§17.2）。
 */
import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Button, Select, Table, Tag, message } from '@pkg/ui'
import { formatDate } from '@pkg/core'
import {
  fetchGoldQuotes,
  fetchGoldSources,
  fetchGoldHistory,
  fetchGoldAlerts,
  pullGoldQuotes,
  fetchGoldNews,
  type GoldQuoteRow,
  type GoldAlertRow,
  type GoldNewsRow
} from '@/api/market'
import type { RouteMeta } from '@/router/routeMeta'
import GoldTrendChart from './components/GoldTrendChart'
import { realtimeClient } from '@/services/realtimeClient'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '黄金行情',
  order: 25,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'MarketGold',
  setup() {
    const quotes = ref<GoldQuoteRow[]>([])
    const tradeDate = ref<string | null>(null)
    const loading = ref(false)

    const sources = ref<Array<{ sourceId: string; productName: string | null }>>([])
    const activeSource = ref<string>('AU9999')
    const history = ref<GoldQuoteRow[]>([])
    const historyLoading = ref(false)

    const alerts = ref<GoldAlertRow[]>([])
    const alertsLoading = ref(false)
    const news = ref<GoldNewsRow[]>([])
    const newsLoading = ref(false)

    const loadQuotes = async () => {
      loading.value = true
      try {
        const res = await fetchGoldQuotes()
        const data = res?.getData()
        if (data) {
          quotes.value = data.records
          tradeDate.value = data.tradeDate
        }
      } finally {
        loading.value = false
      }
    }

    const loadSources = async () => {
      const res = await fetchGoldSources()
      const data = res?.getData()
      if (data) {
        sources.value = data.records
        // 品种下拉默认选中 AU9999（主品种），不在清单时取首项
        if (!sources.value.some(s => s.sourceId === activeSource.value)) {
          activeSource.value = sources.value[0]?.sourceId ?? ''
        }
      }
    }

    const loadHistory = async () => {
      if (!activeSource.value) return
      historyLoading.value = true
      try {
        const res = await fetchGoldHistory({ sourceId: activeSource.value, size: 120 })
        const data = res?.getData()
        if (data) history.value = data.records
      } finally {
        historyLoading.value = false
      }
    }

    const loadAlerts = async () => {
      alertsLoading.value = true
      try {
        const res = await fetchGoldAlerts({ size: 10 })
        const data = res?.getData()
        if (data) alerts.value = data.records
      } finally {
        alertsLoading.value = false
      }
    }

    const loadNews = async () => {
      newsLoading.value = true
      try {
        const res = await fetchGoldNews({ size: 15 })
        const data = res?.getData()
        if (data) news.value = data.records
      } finally {
        newsLoading.value = false
      }
    }

    const loadAll = () => Promise.all([loadQuotes(), loadSources(), loadHistory(), loadAlerts(), loadNews()])
    onMounted(() => void loadAll())

    // T1-8 页内实时：goldPull 节点抓取/告警完成即刷新（WS 无重放，退订靠 onBeforeUnmount）
    let unsubGold: (() => void) | null = null
    onMounted(() => {
      unsubGold = realtimeClient.subscribe('market:gold', () => {
        void loadAll()
      })
    })
    onBeforeUnmount(() => {
      unsubGold?.()
      unsubGold = null
    })

    const handleSourceChange = (v: string) => {
      activeSource.value = v
      void loadHistory()
    }

    // 手动抓取：固定 key 复用同一 toast（§17.2），结束后整页数据刷新
    let pulling = false
    const handlePull = async () => {
      if (pulling) return
      pulling = true
      message.loading({ key: 'gold-pull', content: '抓取中...', duration: 0 })
      try {
        const res = await pullGoldQuotes()
        const data = res?.getData()
        if (data) {
          const failMsg = Object.entries(data.sourceStatus).map(([k, v]) => `${k}: ${v}`).join('；')
          if (failMsg) message.warning({ key: 'gold-pull', content: `成功 ${data.okCount} 源/${data.total} 行；失败：${failMsg}`, duration: 5 })
          else message.success({ key: 'gold-pull', content: `抓取完成：${data.total} 行`, duration: 3 })
        } else {
          message.destroy('gold-pull')
        }
        await loadAll()
      } catch {
        message.destroy('gold-pull')
      } finally {
        pulling = false
      }
    }

    const toneOf = (v: number | null) => (v === null || v === 0 ? 'flat' : v > 0 ? 'up' : 'down')

    return () => (
      <div class="ice-market-gold">
        <div class="ice-market-gold__bar">
          <div class="ice-market-gold__bar-title">
            黄金行情
            {tradeDate.value && <span class="ice-market-gold__bar-date">交易日 {tradeDate.value}</span>}
          </div>
          <Button type="primary" loading={loading.value} onClick={() => void handlePull()}>
            刷新行情
          </Button>
        </div>

        <div class="ice-market-gold__section">
          <div class="ice-market-gold__section-title">当日快照（上海黄金交易所现货 · 东财 push2 承载）</div>
          <Table
            dataSource={quotes.value}
            rowKey="id"
            loading={loading.value}
            pagination={false}
            size="small"
            columns={[
              { dataIndex: 'sourceId', title: '品种', width: 110 },
              { dataIndex: 'productName', title: '名称', minWidth: 130, customRender: ({ text }: { text: string }) => text || '-' },
              {
                dataIndex: 'latestPrice',
                title: '最新价（元/克）',
                width: 130,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (text === null ? '-' : Number(text).toFixed(2))
              },
              { dataIndex: 'prevClose', title: '昨收', width: 100, align: 'right', customRender: ({ text }: { text: number | null }) => (text === null ? '-' : Number(text).toFixed(2)) },
              {
                dataIndex: 'changeAmt',
                title: '涨跌',
                width: 90,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (
                  <span class="ice-market-gold__change" data-change={toneOf(text === null ? null : Number(text))}>
                    {text === null ? '-' : `${Number(text) > 0 ? '+' : ''}${Number(text).toFixed(2)}`}
                  </span>
                )
              },
              {
                dataIndex: 'changePct',
                title: '涨跌幅',
                width: 100,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (
                  <span class="ice-market-gold__change" data-change={toneOf(text === null ? null : Number(text))}>
                    {text === null ? '-' : `${Number(text) > 0 ? '+' : ''}${Number(text).toFixed(2)}%`}
                  </span>
                )
              },
              {
                dataIndex: 'pullTime',
                title: '更新时间',
                width: 150,
                customRender: ({ text }: { text: string }) => (text ? formatDate(text, 'YYYY-MM-DD HH:mm') : '-')
              }
            ]}
          />
        </div>

        <div class="ice-market-gold__section">
          <div class="ice-market-gold__section-title">历史走势</div>
          <div class="ice-market-gold__trend-bar">
            <Select
              class="ice-market-gold__trend-select"
              value={activeSource.value}
              onChange={(v: string) => handleSourceChange(v)}
              options={sources.value.map(s => ({ value: s.sourceId, label: s.productName ?? s.sourceId }))}
            />
            <span class="ice-market-gold__trend-hint">历史数据自 M1 接入日起累积</span>
          </div>
          {historyLoading.value ? (
            <div class="ice-market-gold__chart-loading">加载中...</div>
          ) : history.value.length === 0 ? (
            <div class="ice-market-gold__chart-loading">暂无历史数据（点「刷新行情」抓一轮，逐日累积后成线）</div>
          ) : (
            <GoldTrendChart records={history.value} label={sources.value.find(s => s.sourceId === activeSource.value)?.productName ?? activeSource.value} />
          )}
        </div>

        <div class="ice-market-gold__section">
          <div class="ice-market-gold__section-title">阈值异动记录（cron_config gold_alert_threshold，默认 ±2 元/克或 ±0.8%）</div>
          <Table
            dataSource={alerts.value}
            rowKey="id"
            loading={alertsLoading.value}
            pagination={false}
            size="small"
            columns={[
              { dataIndex: 'tradeDate', title: '交易日', width: 110 },
              { dataIndex: 'sourceId', title: '品种', width: 110 },
              { dataIndex: 'productName', title: '名称', minWidth: 120, customRender: ({ text }: { text: string }) => text || '-' },
              {
                dataIndex: 'prevPrice',
                title: '变动',
                minWidth: 160,
                customRender: ({ record }: { record: GoldAlertRow }) => (
                  <span>
                    {record.prevPrice === null ? '-' : Number(record.prevPrice).toFixed(2)} → {record.currPrice === null ? '-' : Number(record.currPrice).toFixed(2)}
                    <span class="ice-market-gold__change" data-change={record.direction}>
                      {' '}（{record.changeAmt !== null && Number(record.changeAmt) > 0 ? '+' : ''}{record.changeAmt === null ? '-' : Number(record.changeAmt).toFixed(2)} / {record.changePct === null ? '-' : Number(record.changePct).toFixed(2)}%）
                    </span>
                  </span>
                )
              },
              {
                dataIndex: 'direction',
                title: '方向',
                width: 80,
                customRender: ({ text }: { text: string }) => (
                  <Tag color={text === 'up' ? 'error' : 'success'}>{text === 'up' ? '上涨' : '下跌'}</Tag>
                )
              },
              {
                dataIndex: 'createdAt',
                title: '触发时间',
                width: 150,
                customRender: ({ text }: { text: string }) => (text ? formatDate(text, 'YYYY-MM-DD HH:mm') : '-')
              }
            ]}
          />
        </div>
        <div class="ice-market-gold__section">
          <div class="ice-market-gold__section-title">黄金消息（关键词过滤全源新闻 · cron_config gold_news_keywords 可调）</div>
          <Table
            dataSource={news.value}
            rowKey="id"
            loading={newsLoading.value}
            pagination={false}
            size="small"
            columns={[
              {
                dataIndex: 'publishedAt',
                title: '时间',
                width: 150,
                customRender: ({ text }: { text: string }) => (text ? formatDate(text, 'YYYY-MM-DD HH:mm') : '-')
              },
              {
                dataIndex: 'title',
                title: '标题',
                minWidth: 300,
                customRender: ({ record }: { record: GoldNewsRow }) =>
                  record.url ? (
                    <a class="ice-market-gold__news-link" href={record.url} target="_blank" rel="noreferrer">
                      {record.title}
                    </a>
                  ) : (
                    record.title
                  )
              },
              {
                dataIndex: 'source',
                title: '来源',
                width: 110,
                customRender: ({ text }: { text: string }) => <Tag>{text}</Tag>
              },
              {
                dataIndex: 'multiSourceConfirmed',
                title: '多源',
                width: 70,
                customRender: ({ record }: { record: GoldNewsRow }) => (record.multiSourceConfirmed ? <Tag color="red">多源</Tag> : '-')
              }
            ]}
          />
        </div>
      </div>
    )
  }
})
