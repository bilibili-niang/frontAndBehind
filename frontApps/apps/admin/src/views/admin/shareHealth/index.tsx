/**
 * 资源健康度日报页（R11）
 *
 * 2026-09-12 改版：
 * - 顶部最新快照摘要卡（四率 + 三缺口），缺口/失效率卡片可点击下钻异常资源清单
 * - Tabs：健康度趋势（快照表，加统计日期范围筛选）| 异常资源（实时清单，类型/平台/关键词筛选）
 * 异常资源口径与快照指标冻结一致（ShareHealthService.collectMetrics / ShareRepository.findAbnormalPage）。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §3.2
 */
import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Button, Segmented, Tag, message } from '@pkg/ui'
import { useConfirmAction } from '@/composables/useConfirmAction'
import { useSearchTable, formatDate } from '@pkg/core'
import {
  getLatestShareHealth,
  type AbnormalType,
  type HealthMetrics,
  type LatestSnapshot,
  type ShareHealthSnapshot
} from '@/api/shareHealth'
import { LINK_STATUS_TAG_LABEL, PLATFORM_LABELS, PLATFORM_OPTIONS } from '@/constants/share'
import { adminBackfillFid, } from '@/api/share'
import { taskEventKey } from '@/constants/share'
import { realtimeClient } from '@/services/realtimeClient'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '资源健康度',
  order: 50,
  requiresAuth: true,
  role: 'admin',
  // 卡片锁到视口高：异常资源 20 行改为表体内部滚动，不再把整页撑高
  fillHeight: true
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
  { key: 'notFoundStale', label: 'notFound 超期' },
  { key: 'quarkNoFid', label: '夸克未取 fid' }
]

/** 卡片 → 异常资源下钻映射（可点击下钻的卡片） */
const CARD_DRILLDOWN: Partial<Record<keyof HealthMetrics['rates'] | keyof HealthMetrics['gaps'], AbnormalType>> = {
  invalidRate: 'invalid',
  tmdbMissing: 'tmdbMissing',
  liveNoTree: 'liveNoTree',
  notFoundStale: 'notFoundStale',
  quarkNoFid: 'noFid'
}

const PLATFORM_TABLE_HEADER = ['平台', '总量', '活链', '有树', '有元数据']

const ABNORMAL_TYPE_OPTIONS: Array<{ label: string; value: AbnormalType }> = [
  { label: '失效链接', value: 'invalid' },
  { label: '活链无树', value: 'liveNoTree' },
  { label: 'TMDB 缺失', value: 'tmdbMissing' },
  { label: 'notFound 超期', value: 'notFoundStale' },
  { label: '夸克未取 fid', value: 'noFid' },
  { label: '检测异常', value: 'error' },
  { label: '未检测', value: 'unchecked' }
]

export default defineComponent({
  name: 'ShareHealthList',
  setup() {
    const latest = ref<LatestSnapshot | null>(null)
    const activeTab = ref<'trend' | 'abnormal'>('trend')
    const abnormalType = ref<AbnormalType>('invalid')
    const fidBackfilling = ref(false)
    let fidUnsubFinished: (() => void) | null = null

    /** 夸克缺口一键补 fid：触发定量重爬批次（noFid 队列，后台任务经 WS/消息盒子推进度） */
    const triggerFidBackfill = () => {
      useConfirmAction({
        title: '补一批夸克 fid',
        content: () => '将以 4 道并发重爬 200 条「有树但缺 fid」的夸克资源（后台任务，进度见消息通知），完成后缺口数字自动下降。继续？',
        confirmText: '开始补齐',
        danger: true,
        onConfirm: async () => {
          fidBackfilling.value = true
          try {
            const res = await adminBackfillFid(200)
            if (res?.isSuccess()) {
              // 进度语义提示保留：开始/完成两个时机（api 层 adminBackfillFid 成功静默，无双弹）
              message.success('补 fid 批次已开始')
              abnormalTable.refresh()
              const latestRes = await getLatestShareHealth()
              latest.value = latestRes?.getData() ?? null
              // 批次完成回执（WS）到达时自动刷新缺口卡与清单——数字实时下降不用手动搜索
              const jobId = res.getData()?.jobId
              if (jobId) {
                const unsub = realtimeClient.subscribe(taskEventKey.fileTreeRefresh(jobId, 'finished'), () => {
                  unsub()
                  void (async () => {
                    const fresh = await getLatestShareHealth()
                    latest.value = fresh?.getData() ?? null
                    abnormalTable.refresh()
                    message.success('补 fid 批次完成，缺口已更新')
                  })()
                })
                fidUnsubFinished = unsub
              }
            }
          } finally {
            fidBackfilling.value = false
          }
        }
      })
    }

    onBeforeUnmount(() => {
      fidUnsubFinished?.()
      fidUnsubFinished = null
    })

    onMounted(async () => {
      const res = await getLatestShareHealth()
      latest.value = res?.getData() ?? null
    })

    /** 卡片下钻：切到异常资源 Tab 并定位类型 */
    const drillToAbnormal = (type: AbnormalType) => {
      abnormalType.value = type
      activeTab.value = 'abnormal'
      abnormalTable.refresh()
    }

    const renderLatest = () => {
      if (!latest.value) return null
      const { metrics, statDate, persisted } = latest.value
      const renderCard = (key: string, value: string | number, label: string, drill?: AbnormalType) => (
        <div
          key={key}
          class={['health-card', { 'is-gap': !!drill, 'is-clickable': !!drill }]}
          title={drill ? `点击查看${label}清单` : undefined}
          onClick={drill ? () => drillToAbnormal(drill) : undefined}
        >
          <span class="health-card-value">{value}</span>
          <span class="health-card-label">{label}</span>
        </div>
      )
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
            {RATE_CARDS.map(({ key, label }) =>
              renderCard(key, `${metrics.rates[key]}%`, label, CARD_DRILLDOWN[key])
            )}
            {GAP_CARDS.map(({ key, label }) =>
              renderCard(key, metrics.gaps[key], label, CARD_DRILLDOWN[key])
            )}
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

    // ---- 健康度趋势：统计日期范围筛选 ----
    const trendTable = useSearchTable({
      key: 'share-health-list',
      title: '健康度趋势',
      className: 'share-health-list',
      requestURL: '/api/admin/share-health/snapshots',
      filter: {
        list: [
          {
            key: 'statDateFrom',
            label: '统计日期从',
            type: 'date-picker',
            fixed: true,
            flex: 4,
            minWidth: 170,
            config: { showTime: false, valueFormat: 'YYYY-MM-DD', placeholder: '开始日期' }
          },
          {
            key: 'statDateTo',
            label: '至',
            type: 'date-picker',
            fixed: true,
            flex: 4,
            minWidth: 170,
            config: { showTime: false, valueFormat: 'YYYY-MM-DD', placeholder: '结束日期' }
          }
        ]
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        statDateFrom: params.statDateFrom || undefined,
        statDateTo: params.statDateTo || undefined
      }),
      table: {
        rowKey: 'id',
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
            dataIndex: ['metrics', 'gaps', 'quarkNoFid'],
            title: '夸克未取 fid',
            width: 110,
            // 该指标 2026-10-06 起采集，历史快照无此字段——显示 '-' 而非误导性的 0
            customRender: ({ text }: any) =>
              text == null ? '-' : text > 0 ? <Tag color="orange">{text}</Tag> : <Tag color="green">0</Tag>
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
            customRender: ({ text }: any) => formatDate(text) || '-'
          }
        ],
        expandable: {
          expandedRowRender: (record: ShareHealthSnapshot) => renderPlatformRows(record.metrics)
        }
      }
    } as any)

    // ---- 异常资源清单：类型 Segmented + 平台/关键词筛选 ----
    const abnormalTable = useSearchTable({
      key: 'share-health-abnormal',
      title: '异常资源',
      className: 'share-health-abnormal',
      requestURL: '/api/admin/share-health/abnormal-resources',
      filter: {
        list: [
          { key: 'keyword', label: '标题', type: 'input', fixed: true, flex: 4, minWidth: 200 },
          {
            key: 'platform',
            label: '平台',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 4,
            minWidth: 150,
            config: { options: PLATFORM_OPTIONS, placeholder: '全部平台' }
          }
        ]
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        abnormalType: abnormalType.value,
        platform: params.platform || undefined,
        keyword: params.keyword || undefined
      }),
      table: {
        rowKey: 'id',
        columns: [
          {
            dataIndex: 'title',
            title: '标题',
            width: 220,
            customRender: ({ record }: any) => (
              <span title={record.url}>{record.title || '-'}</span>
            )
          },
          {
            dataIndex: 'platform',
            title: '平台',
            width: 110,
            customRender: ({ text }: any) => PLATFORM_LABELS[text] || text || '-'
          },
          {
            dataIndex: 'linkStatus',
            title: '链接状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = (LINK_STATUS_TAG_LABEL as any)[text]
              return conf ? <Tag color={conf.color}>{conf.label}</Tag> : '-'
            }
          },
          { dataIndex: 'extractCode', title: '提取码', width: 90, customRender: ({ text }: any) => text || '-' },
          {
            dataIndex: 'tmdbTitle',
            title: 'TMDB 标题',
            width: 180,
            customRender: ({ record }: any) => {
              if (record.tmdbTitle) return record.tmdbTitle
              return record.tmdbNotFound ? <Tag color="orange">未匹配</Tag> : '-'
            }
          },
          {
            dataIndex: 'linkCheckReason',
            title: '判定依据',
            width: 220,
            customRender: ({ text }: any) => (
              <span class="abnormal-reason" title={text || undefined}>
                {text || '-'}
              </span>
            )
          },
          {
            dataIndex: 'updatedAt',
            title: '更新时间',
            width: 160,
            customRender: ({ text }: any) => formatDate(text) || '-'
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 80,
            customRender: ({ record }: any) => (
              <a href={`#/share/detail/${record.id}`} target="_blank" rel="noopener">
                详情
              </a>
            )
          }
        ]
      }
    } as any)

    // 组件别名（JSX 大写开头规范；useSearchTable 返回的 Table 为组件对象）
    const TrendTable = trendTable.Table
    const AbnormalTable = abnormalTable.Table

    return () => (
      <div class="share-health-page">
        {renderLatest()}
        <Segmented
          value={activeTab.value}
          onUpdate:value={(val) => {
            // Segmented options 仅含 trend/abnormal 两值，运行时必命中其一（零行为变化）
            if (val === 'trend' || val === 'abnormal') activeTab.value = val
          }}
          options={[
            { label: '健康度趋势', value: 'trend' },
            { label: '异常资源', value: 'abnormal' }
          ]}
          class="share-health-tabs"
        />
        {activeTab.value === 'trend' ? (
          <TrendTable />
        ) : (
          <div class="share-health-abnormal-panel">
            <div class="share-health-abnormal-toolbar">
              <Segmented
                value={abnormalType.value}
                onUpdate:value={(val) => {
                  // 用 options 反查收窄 SegmentedValue → AbnormalType；options 恒含 val，运行时必命中
                  const next = ABNORMAL_TYPE_OPTIONS.find((opt) => opt.value === val)?.value
                  if (next === undefined) return
                  abnormalType.value = next
                  abnormalTable.refresh()
                }}
                options={ABNORMAL_TYPE_OPTIONS}
              />
              {abnormalType.value === 'noFid' && (
                <Button
                  type="primary"
                  size="small"
                  loading={fidBackfilling.value}
                  onClick={triggerFidBackfill}
                >
                  补一批 fid（200 条 ×4 并发）
                </Button>
              )}
            </div>
            <AbnormalTable />
          </div>
        )}
      </div>
    )
  }
})
