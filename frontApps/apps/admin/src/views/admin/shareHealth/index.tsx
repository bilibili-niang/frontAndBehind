/**
 * 资源健康度日报页（R11）
 *
 * 最新快照摘要卡（四率 + 三缺口）+ 趋势分页表（useSearchTable），
 * 行展开显示当日平台分布。数据由 shareHealth 定时任务每日落库。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §3.2
 */
import { defineComponent, onMounted, ref } from 'vue'
import { Tag } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import {
  getLatestShareHealth,
  type HealthMetrics,
  type LatestSnapshot,
  type ShareHealthSnapshot
} from '@/api/shareHealth'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '资源健康度',
  icon: 'trend-two',
  order: 4,
  requiresAuth: true,
  role: 'admin'
}

const RATE_CARDS: Array<{ key: keyof HealthMetrics['rates']; label: string }> = [
  { key: 'invalidRate', label: '失效率' },
  { key: 'extractRate', label: '有码率' },
  { key: 'treeRate', label: '建树率' },
  { key: 'tmdbRate', label: 'TMDB 覆盖率' }
]

const GAP_CARDS: Array<{ key: keyof HealthMetrics['gaps']; label: string }> = [
  { key: 'tmdbMissing', label: 'TMDB 缺失' },
  { key: 'liveNoTree', label: '活链无树' },
  { key: 'notFoundStale', label: 'notFound 超期' }
]

const PLATFORM_TABLE_HEADER = ['平台', '总量', '活链', '有树', '有元数据']

export default defineComponent({
  name: 'ShareHealthList',
  setup() {
    const latest = ref<LatestSnapshot | null>(null)

    onMounted(async () => {
      const res = await getLatestShareHealth()
      latest.value = res.data || null
    })

    const renderLatest = () => {
      if (!latest.value) return null
      const { metrics, statDate, persisted } = latest.value
      return (
        <div class="health-summary">
          <div class="health-summary-head">
            <span class="health-summary-date">{statDate}</span>
            <span class="health-summary-total">资源总量 {metrics.total}</span>
            {persisted ? (
              <Tag color="green">当日快照</Tag>
            ) : (
              <Tag color="orange">实时采集（今日快照尚未生成）</Tag>
            )}
          </div>
          <div class="health-cards">
            {RATE_CARDS.map(({ key, label }) => (
              <div class="health-card" key={key}>
                <span class="health-card-value">{metrics.rates[key]}%</span>
                <span class="health-card-label">{label}</span>
              </div>
            ))}
            {GAP_CARDS.map(({ key, label }) => (
              <div class="health-card is-gap" key={key}>
                <span class="health-card-value">{metrics.gaps[key]}</span>
                <span class="health-card-label">{label}</span>
              </div>
            ))}
          </div>
        </div>
      )
    }

    const renderPlatformRows = (metrics: HealthMetrics) => (
      <div class="platform-expand">
        <div class="platform-row platform-row-head">
          {PLATFORM_TABLE_HEADER.map(title => (
            <span class="platform-cell" key={title}>
              {title}
            </span>
          ))}
        </div>
        {metrics.byPlatform.map(p => (
          <div class="platform-row" key={p.platform}>
            <span class="platform-cell">{p.platform}</span>
            <span class="platform-cell">{p.total}</span>
            <span class="platform-cell">{p.valid}</span>
            <span class="platform-cell">{p.hasTree}</span>
            <span class="platform-cell">{p.hasMeta}</span>
          </div>
        ))}
      </div>
    )

    const { Table } = useSearchTable({
      key: 'share-health-list',
      title: '健康度趋势',
      className: 'share-health-list',
      requestURL: '/api/admin/share-health/snapshots',
      table: {
        columns: [
          { dataIndex: 'statDate', title: '统计日期', width: 120 },
          { dataIndex: ['metrics', 'total'], title: '资源总量', width: 100 },
          {
            dataIndex: ['metrics', 'rates', 'invalidRate'],
            title: '失效率',
            width: 90,
            customRender: ({ text }: any) => `${text ?? 0}%`
          },
          {
            dataIndex: ['metrics', 'rates', 'extractRate'],
            title: '有码率',
            width: 90,
            customRender: ({ text }: any) => `${text ?? 0}%`
          },
          {
            dataIndex: ['metrics', 'rates', 'treeRate'],
            title: '建树率',
            width: 90,
            customRender: ({ text }: any) => `${text ?? 0}%`
          },
          {
            dataIndex: ['metrics', 'rates', 'tmdbRate'],
            title: 'TMDB 覆盖率',
            width: 120,
            customRender: ({ text }: any) => `${text ?? 0}%`
          },
          {
            dataIndex: ['metrics', 'gaps', 'liveNoTree'],
            title: '活链无树',
            width: 100,
            customRender: ({ text }: any) =>
              text > 0 ? <Tag color="orange">{text}</Tag> : <Tag color="green">0</Tag>
          },
          {
            dataIndex: ['metrics', 'gaps', 'tmdbMissing'],
            title: 'TMDB 缺失',
            width: 110,
            customRender: ({ text }: any) => `${text ?? 0}`
          },
          {
            dataIndex: 'createdAt',
            title: '采集时间',
            width: 160,
            customRender: ({ text }: any) => (text ? new Date(text).toLocaleString() : '-')
          }
        ],
        expandable: {
          expandedRowRender: (record: ShareHealthSnapshot) => renderPlatformRows(record.metrics)
        }
      }
    } as any)

    return () => (
      <div class="share-health-page">
        {renderLatest()}
        <Table />
      </div>
    )
  }
})
