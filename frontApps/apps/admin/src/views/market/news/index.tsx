/**
 * 市场情报新闻页（需求 §6 / 附录 C.9 #3）
 *
 * 方向 Tab × 源过滤列表；标题链接原文；同条多源出现（multiSourceConfirmed）打「多源」徽标
 * （研判阶段该类新闻加权，§10 多源加权）。
 *
 * 列表走 useSearchTable 标准封装（.docs/11-12/代码审查问题修复需求.md P1）：
 * 方向/来源是页面外部筛选，经 onInterceptRequest 闭包注入请求参数；
 * Tab/筛选变化置 resetPage，下一次请求由拦截器改写 current=1（组件内部分页
 * 会被响应体 current 回写归一，见 search-table/index.tsx 数据回填段）。
 */
import { defineComponent, ref } from 'vue'
import { Select, Tabs, TabPane, Tag } from '@pkg/ui'
import { formatDate, useSearchTable } from '@pkg/core'
import { MARKET_DIRECTIONS, SOURCE_NAME_META, sourceName } from '@/constants/market'
import type { MarketNewsRow } from '@/api/market'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '市场新闻',
  order: 40,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'MarketNews',
  setup() {
    const activeKey = ref<string>(MARKET_DIRECTIONS[0].key)
    const sourceFilter = ref<string>('')
    /** Tab/来源变化后下一次请求回第一页（onInterceptRequest 消费后复位） */
    let resetPage = false

    const { Table, refresh } = useSearchTable({
      key: 'market-news-list',
      requestURL: '/api/market/news',
      onInterceptRequest: (params) => {
        const current = resetPage ? 1 : params.current
        resetPage = false
        return {
          ...params,
          direction: activeKey.value,
          source: sourceFilter.value || undefined,
          current
        }
      },
      table: () => ({
        columns: [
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
        ]
      })
    })

    const handleTabChange = (key: string) => {
      activeKey.value = key
      resetPage = true
      refresh()
    }

    const handleSourceChange = (value: string) => {
      sourceFilter.value = value
      resetPage = true
      refresh()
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
        </div>
        <Table />
      </div>
    )
  }
})
