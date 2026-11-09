/**
 * 市场情报新闻页（需求 §6 / 附录 C.9 #3）
 *
 * 方向 Tab × 源过滤列表；标题链接原文；同条多源出现（multiSourceConfirmed）打「多源」徽标
 * （研判阶段该类新闻加权，§10 多源加权）。
 */
import { defineComponent, onMounted, ref } from 'vue'
import { Select, Table, Tabs, TabPane, Tag } from '@pkg/ui'
import { formatDate } from '@pkg/core'
import { fetchMarketNews, type MarketNewsRow } from '@/api/market'
import { MARKET_DIRECTIONS, SOURCE_NAME_META, sourceName } from '@/constants/market'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '市场新闻',
  order: 42,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'MarketNews',
  setup() {
    const activeKey = ref<string>(MARKET_DIRECTIONS[0].key)
    const sourceFilter = ref<string>('')
    const records = ref<MarketNewsRow[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = ref(20)
    const loading = ref(false)

    const load = async () => {
      loading.value = true
      try {
        const res = await fetchMarketNews({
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
      <div class="ice-market-news">
        <Tabs v-model:activeKey={activeKey.value} onChange={handleTabChange}>
          {MARKET_DIRECTIONS.map(d => (
            <TabPane key={d.key} tab={d.label} />
          ))}
        </Tabs>
        <div class="ice-market-news__bar">
          <Select
            class="ice-market-news__source"
            value={sourceFilter.value || undefined}
            placeholder="全部来源"
            allowClear
            onChange={(v: string) => handleSourceChange(v ?? '')}
            options={[
              { value: '', label: '全部来源' },
              ...Object.keys(SOURCE_NAME_META).map(k => ({ value: k, label: SOURCE_NAME_META[k] }))
            ]}
          />
          <span class="ice-market-news__total">共 {total.value} 条</span>
        </div>
        <Table
          dataSource={records.value}
          rowKey="id"
          loading={loading.value}
          pagination={{
            current: current.value,
            pageSize: size.value,
            total: total.value,
            showSizeChanger: false,
            onChange: handlePageChange
          }}
          columns={[
            {
              dataIndex: 'publishedAt',
              title: '时间',
              width: 160,
              customRender: ({ text }: { text: string }) => formatDate(text, 'YYYY-MM-DD HH:mm') || '-'
            },
            {
              dataIndex: 'title',
              title: '标题',
              minWidth: 260,
              customRender: ({ record }: { record: MarketNewsRow }) =>
                record.url ? (
                  <a class="ice-market-news__link" href={record.url} target="_blank" rel="noreferrer">
                    {record.title}
                  </a>
                ) : (
                  <span class="ice-market-news__title">{record.title}</span>
                )
            },
            {
              dataIndex: 'summary',
              title: '摘要',
              minWidth: 220,
              customRender: ({ text }: { text: string }) => (
                <span class="ice-market-news__summary">{text || '-'}</span>
              )
            },
            {
              dataIndex: 'source',
              title: '来源',
              width: 110,
              customRender: ({ text }: { text: string }) => <Tag>{sourceName(text)}</Tag>
            },
            {
              dataIndex: 'multiSourceConfirmed',
              title: '多源确认',
              width: 100,
              customRender: ({ record }: { record: MarketNewsRow }) =>
                record.multiSourceConfirmed ? <Tag color="red">多源</Tag> : '-'
            }
          ]}
        />
      </div>
    )
  }
})
