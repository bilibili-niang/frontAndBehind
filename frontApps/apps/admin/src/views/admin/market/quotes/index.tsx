/**
 * 行情页（需求 §6 / 附录 C.9 #1——表格主体版）
 *
 * 方向 Tab × 源过滤 + 区间行情列表（红涨绿跌）+ 跨源对比表（components/SourceCompare）。
 * QuoteChart/CalendarHeatmap 图表挂载待 echarts 依赖解阻后补（C.7b/C.9b，变更清单 §五）。
 */
import { defineComponent, onMounted, ref } from 'vue'
import { Select, Table, Tabs, TabPane, Tag } from '@pkg/ui'
import { fetchQuoteDaily, type MarketQuoteRow } from '@/api/market'
import { MARKET_DIRECTIONS, SOURCE_NAME_META, changeColor, changeText, sourceName } from '@/constants/market'
import type { RouteMeta } from '@/router/routeMeta'
import SourceCompare from './components/SourceCompare'
import QuoteChart from './components/QuoteChart'
import CalendarHeatmap from './components/CalendarHeatmap'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '行情图表',
  order: 40,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'MarketQuotes',
  setup() {
    const activeKey = ref<string>(MARKET_DIRECTIONS[0].key)
    const sourceFilter = ref<string>('')
    const records = ref<MarketQuoteRow[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = ref(50)
    const loading = ref(false)

    const load = async () => {
      loading.value = true
      try {
        const res = await fetchQuoteDaily({
          direction: activeKey.value,
          source: sourceFilter.value || undefined,
          current: current.value,
          size: size.value
        })
        const data = res?.getData()
        if (data) {
          records.value = data.records
          total.value = data.total
        }
      } finally {
        loading.value = false
      }
    }
    onMounted(() => void load())

    const handleTabChange = (key: string) => {
      activeKey.value = key
      sourceFilter.value = ''
      current.value = 1
      void load()
    }

    const handleSourceChange = (value: string) => {
      sourceFilter.value = value
      current.value = 1
      void load()
    }

    const handlePageChange = (page: number) => {
      current.value = page
      void load()
    }

    return () => (
      <div class="ice-market-quotes">
        <Tabs v-model:activeKey={activeKey.value} onChange={handleTabChange}>
          {MARKET_DIRECTIONS.map(d => (
            <TabPane key={d.key} tab={d.label} />
          ))}
        </Tabs>
        <div class="ice-market-quotes__bar">
          <Select
            class="ice-market-quotes__source"
            value={sourceFilter.value || undefined}
            placeholder="全部来源"
            allowClear
            onChange={(v: string) => handleSourceChange(v ?? '')}
            options={[
              { value: '', label: '全部来源' },
              ...Object.keys(SOURCE_NAME_META).map(k => ({ value: k, label: SOURCE_NAME_META[k] }))
            ]}
          />
          <span class="ice-market-quotes__total">共 {total.value} 条快照</span>
        </div>

        {records.value.length > 0 && (
          <div class="ice-market-quotes__charts">
            <div class="ice-market-quotes__chart-block">
              <div class="ice-market-quotes__chart-title">收盘走势</div>
              <div class="ice-market-quotes__chart-subtitle">当前页快照 · 按标的分线</div>
              <QuoteChart records={records.value} />
            </div>
            <div class="ice-market-quotes__chart-block">
              <div class="ice-market-quotes__chart-title">日历热力</div>
              <div class="ice-market-quotes__chart-subtitle">当日基准涨跌均值 · 红涨绿跌</div>
              <CalendarHeatmap records={records.value} />
            </div>
          </div>
        )}

        <div class="ice-market-quotes__table">
          <Table
            dataSource={records.value}
            rowKey="id"
            loading={loading.value}
            scroll={{ x: 1130 }}
            pagination={{
              current: current.value,
              pageSize: size.value,
              total: total.value,
              showSizeChanger: false,
              onChange: handlePageChange
            }}
            columns={[
              { dataIndex: 'tradeDate', title: '日期', width: 110 },
              {
                dataIndex: 'symbol',
                title: '标的',
                width: 110,
                customRender: ({ text }: { text: string }) => <span class="ice-market-quotes__symbol">{text}</span>
              },
              {
                dataIndex: 'symbolName',
                title: '名称',
                minWidth: 140,
                customRender: ({ text }: { text: string }) => text || '-'
              },
              {
                dataIndex: 'close',
                title: '收盘 / 涨跌幅',
                width: 150,
                align: 'right',
                customRender: ({ record }: { record: MarketQuoteRow }) => (
                  <span class="ice-market-quotes__close">
                    <span class="ice-market-quotes__close-num">
                      {record.close === null ? '-' : Number(record.close).toFixed(4)}
                    </span>
                    <span
                      class="ice-market-quotes__change"
                      data-change={record.changePct !== null && record.changePct > 0 ? 'up' : record.changePct !== null && record.changePct < 0 ? 'down' : 'flat'}
                    >
                      {changeText(record.changePct)}
                    </span>
                  </span>
                )
              },
              {
                dataIndex: 'open',
                title: '开盘',
                width: 90,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (text === null ? '-' : Number(text).toFixed(4))
              },
              {
                dataIndex: 'high',
                title: '最高',
                width: 90,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (text === null ? '-' : Number(text).toFixed(4))
              },
              {
                dataIndex: 'low',
                title: '最低',
                width: 90,
                align: 'right',
                customRender: ({ text }: { text: number | null }) => (text === null ? '-' : Number(text).toFixed(4))
              },
              {
                dataIndex: 'volume',
                title: '成交量',
                width: 110,
                align: 'right',
                customRender: ({ text }: { text: number | null }) =>
                  text === null ? '-' : Number(text).toLocaleString('zh-CN')
              },
              {
                dataIndex: 'turnover',
                title: '成交额',
                width: 120,
                align: 'right',
                customRender: ({ text }: { text: number | null }) =>
                  text === null ? '-' : `${(Number(text) / 1e8).toFixed(2)} 亿`
              },
              {
                dataIndex: 'source',
                title: '来源',
                width: 100,
                customRender: ({ text }: { text: string }) => <Tag>{sourceName(text)}</Tag>
              }
            ]}
          />
        </div>

        {!sourceFilter.value && (
          <div class="ice-market-quotes__compare">
            <div class="ice-market-quotes__compare-title">跨源对比</div>
            <div class="ice-market-quotes__compare-subtitle">同标的同日多源收盘/涨跌幅对齐 · 互斥采集互为备份</div>
            <SourceCompare records={records.value} />
          </div>
        )}
      </div>
    )
  }
})
