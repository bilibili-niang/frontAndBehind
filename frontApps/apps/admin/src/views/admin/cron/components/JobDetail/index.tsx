/**
 * 定时任务详情弹层（详情 + 执行统计 + 执行日志）
 *
 * 日志列表按 use-search-table-modal 范式：useModal 承载 + useSearchTable 托管分页
 * 来源：.docs/08-26/定时任务系统需求实现文档.md §7.3
 */
import { defineComponent, onMounted, ref, type PropType } from 'vue'
import { Button, Spin, Tag } from '@pkg/ui'
import { useModal, useSearchTable } from '@pkg/core'
import { getCronJob, getCronJobStats, type CronJob, type JobStats } from '@/api/cron'

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  idle: { label: '空闲', color: 'green' },
  running: { label: '运行中', color: 'blue' },
  paused: { label: '已暂停', color: 'orange' },
  error: { label: '异常', color: 'red' }
}

const LOG_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  running: { label: '执行中', color: 'blue' },
  success: { label: '成功', color: 'green' },
  failed: { label: '失败', color: 'red' },
  timeout: { label: '超时', color: 'orange' }
}

const TRIGGER_LABEL: Record<string, string> = {
  scheduled: '定时',
  manual: '手动'
}

const formatTime = (value: string | null) => (value ? new Date(value).toLocaleString() : '-')

export default defineComponent({
  name: 'CronJobDetail',
  props: {
    jobId: { type: String, required: true },
    onClose: { type: Function as PropType<() => void>, required: true }
  },
  setup(props) {
    const job = ref<CronJob | null>(null)
    const stats = ref<JobStats | null>(null)
    const loading = ref(false)

    const fetchData = async () => {
      loading.value = true
      try {
        const [jobRes, statsRes] = await Promise.all([
          getCronJob(props.jobId),
          getCronJobStats(props.jobId)
        ])
        job.value = jobRes.data
        stats.value = statsRes.data
      } finally {
        loading.value = false
      }
    }

    onMounted(fetchData)

    /** 执行日志弹层：useModal + useSearchTable（skill 范式） */
    let logModal: { close?: () => void } | null = null
    const openLogs = () => {
      const { Table } = useSearchTable({
        key: `cron-job-logs-${props.jobId}`,
        title: '执行日志',
        requestURL: `/api/cron/jobs/${props.jobId}/logs`,
        filter: {
          list: [
            {
              key: 'status',
              label: '状态',
              type: 'select',
              fixed: false,
              flex: 2,
              config: {
                options: [
                  { value: '', label: '全部' },
                  { value: 'running', label: '执行中' },
                  { value: 'success', label: '成功' },
                  { value: 'failed', label: '失败' },
                  { value: 'timeout', label: '超时' }
                ]
              }
            }
          ]
        },
        onInterceptRequest: (params: any) => ({
          current: params.current,
          size: params.size,
          status: params.status || undefined
        }),
        table: {
          columns: [
            {
              dataIndex: 'status',
              title: '状态',
              width: 80,
              customRender: ({ text }: any) => {
                const conf = LOG_STATUS_LABEL[text] || { label: text, color: 'default' }
                return <Tag color={conf.color}>{conf.label}</Tag>
              }
            },
            {
              dataIndex: 'triggerType',
              title: '触发',
              width: 70,
              customRender: ({ text }: any) => TRIGGER_LABEL[text] || text || '-'
            },
            {
              dataIndex: 'message',
              title: '消息',
              minWidth: 220,
              customRender: ({ record }: any) => (
                <span class="cron-job-detail__log-message" title={record.errorMessage || record.message || ''}>
                  {record.errorMessage || record.message || '-'}
                </span>
              )
            },
            {
              dataIndex: 'duration',
              title: '耗时',
              width: 80,
              customRender: ({ text }: any) => (text !== null && text !== undefined ? `${text}s` : '-')
            },
            {
              dataIndex: 'createdAt',
              title: '开始时间',
              width: 150,
              customRender: ({ text }: any) => formatTime(text)
            }
          ]
        }
      } as any)

      logModal = useModal({
        title: `执行日志 - ${job.value?.name || ''}`,
        width: 860,
        content: Table,
        actions: () => (
          <Button onClick={() => logModal?.close?.()}>关闭</Button>
        )
      })
    }

    const renderStatItem = (label: string, value: any) => (
      <div class="cron-job-detail__stat-item">
        <span class="cron-job-detail__stat-value">{value}</span>
        <span class="cron-job-detail__stat-label">{label}</span>
      </div>
    )

    const renderDetailItem = (label: string, value: any) => (
      <div class="cron-job-detail__item">
        <span class="cron-job-detail__item-label">{label}</span>
        <span class="cron-job-detail__item-value">{value}</span>
      </div>
    )

    let modal: { close?: () => void } | null = null
    modal = useModal({
      title: '任务详情',
      width: 720,
      rootClassName: 'cron-job-detail-modal',
      afterClose: () => props.onClose(),
      content: () => (
        <Spin spinning={loading.value}>
          {job.value ? (
            <div class="cron-job-detail">
              <section class="cron-job-detail__section">
                <h4 class="cron-job-detail__section-title">基本信息</h4>
                {renderDetailItem('任务名称', job.value.name)}
                {renderDetailItem('任务类型', job.value.type)}
                {renderDetailItem('描述', job.value.description || '-')}
                {renderDetailItem(
                  '状态',
                  (() => {
                    const conf = STATUS_LABEL[job.value.status] || { label: job.value.status, color: 'default' }
                    return <Tag color={conf.color}>{conf.label}</Tag>
                  })()
                )}
                {renderDetailItem(
                  '调度规则',
                  job.value.scheduleType === 'cron'
                    ? job.value.schedule
                    : job.value.scheduleType === 'interval'
                      ? `每 ${job.value.intervalValue} ${job.value.intervalUnit}`
                      : `${job.value.schedule}（单次）`
                )}
                {renderDetailItem(
                  '随机延迟',
                  job.value.randomDelayMax > 0
                    ? `${job.value.randomDelayMin} ~ ${job.value.randomDelayMax} 分钟`
                    : '无'
                )}
                {renderDetailItem('下次执行', formatTime(job.value.nextRunAt))}
                {renderDetailItem('上次执行', formatTime(job.value.lastRunAt))}
                {renderDetailItem('上次结果', job.value.lastRunMessage || '-')}
              </section>

              <section class="cron-job-detail__section">
                <h4 class="cron-job-detail__section-title">执行统计</h4>
                {stats.value ? (
                  <div class="cron-job-detail__stats">
                    {renderStatItem('执行次数', stats.value.totalRuns)}
                    {renderStatItem('成功率', `${stats.value.successRate}%`)}
                    {renderStatItem('平均耗时', `${stats.value.avgDuration}s`)}
                    {renderStatItem('累计链接', stats.value.totalLinks)}
                  </div>
                ) : (
                  <span>暂无统计</span>
                )}
              </section>

              <section class="cron-job-detail__section">
                <h4 class="cron-job-detail__section-title">任务配置</h4>
                <pre class="cron-job-detail__config">{JSON.stringify(job.value.config, null, 2)}</pre>
              </section>
            </div>
          ) : (
            <div class="cron-job-detail__placeholder" />
          )}
        </Spin>
      ),
      actions: () => (
        <div class="cron-job-detail__actions">
          <Button type="primary" onClick={openLogs}>
            查看执行日志
          </Button>
          <Button onClick={() => modal?.close?.()}>关闭</Button>
        </div>
      )
    })

    return () => null
  }
})
