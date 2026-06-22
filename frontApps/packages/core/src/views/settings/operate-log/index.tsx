import { defineComponent } from 'vue'
import { useSearchTable, useTableAction } from '../../../components/search-table'
import { Button, Drawer, JsonView, message, Tag } from '@pkg/ui'
import { $getOperateLogListV2, $getOperateLogDetail } from '../../../api/log'
import { ref } from 'vue'
import { safeParse } from '@pkg/utils'

const METHOD_OPTIONS = [
  { value: 'GET', label: 'GET' },
  { value: 'POST', label: 'POST' },
  { value: 'PUT', label: 'PUT' },
  { value: 'DELETE', label: 'DELETE' }
]

const METHOD_COLORS: Record<string, string> = {
  GET: 'blue',
  POST: 'green',
  PUT: 'orange',
  DELETE: 'red'
}

export default defineComponent({
  name: 'OperateLog',
  setup() {
    const drawerVisible = ref(false)
    const detailLoading = ref(false)
    const detailData = ref<any>(null)

    const { Table, refresh } = useSearchTable({
      title: '操作日志',
      requestURL: '/log/operate/list',
      request: $getOperateLogListV2,
      filter: {
        list: [
          { key: 'userName', label: '操作用户', type: 'input', fixed: true },
          { key: 'module', label: '模块', type: 'input' },
          {
            key: 'method',
            label: 'HTTP 方法',
            type: 'select',
            config: { options: METHOD_OPTIONS }
          },
          { key: 'url', label: '请求 URL', type: 'input' },
          { key: 'startTime', label: '开始时间', type: 'date-picker' },
          { key: 'endTime', label: '结束时间', type: 'date-picker' }
        ]
      },
      table: {
        columns: [
          { title: '操作用户', dataIndex: 'userName', width: 140 },
          { title: '模块', dataIndex: 'module', width: 160 },
          {
            title: 'HTTP 方法',
            dataIndex: 'method',
            width: 110,
            customRender: ({ text }) => (
              <Tag color={METHOD_COLORS[text] ?? 'default'}>{text}</Tag>
            )
          },
          { title: '请求 URL', dataIndex: 'url', width: 280, ellipsis: true },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            customRender: ({ text }) => {
              if (text === 1) return <Tag color="success">成功</Tag>
              if (text === 0) return <Tag color="error">失败</Tag>
              return <Tag>{text}</Tag>
            }
          },
          { title: '耗时 (ms)', dataIndex: 'duration', width: 110, sorter: true },
          { title: 'IP', dataIndex: 'ip', width: 140, hidden: true },
          { title: '错误信息', dataIndex: 'errorMsg', width: 200, ellipsis: true },
          {
            title: '操作时间',
            dataIndex: 'createdAt',
            width: 180,
            fixed: 'right',
            sorter: true
          },
          {
            title: '操作',
            width: 100,
            fixed: 'right',
            customRender: ({ record }) =>
              useTableAction({
                list: [
                  {
                    title: '查看详情',
                    type: 'default',
                    onClick: async () => {
                      drawerVisible.value = true
                      detailLoading.value = true
                      try {
                        const res: any = await $getOperateLogDetail(record.id)
                        detailData.value = res.data
                      } catch (e: any) {
                        message.error(e?.message || '加载失败')
                      } finally {
                        detailLoading.value = false
                      }
                    }
                  }
                ]
              })
          }
        ]
      }
    })

    return () => (
      <div>
        <Table />
        <Drawer
          modelValue={drawerVisible.value}
          onUpdate:modelValue={(v: boolean) => (drawerVisible.value = v)}
          title="操作日志详情"
          width={720}
        >
          {detailLoading.value ? (
            <div style="padding:40px;text-align:center;">加载中...</div>
          ) : detailData.value ? (
            <div class="operate-log-detail">
              <div class="operate-log-detail__row">
                <label>操作用户：</label>
                <span>{detailData.value.userName}</span>
              </div>
              <div class="operate-log-detail__row">
                <label>模块：</label>
                <span>{detailData.value.module}</span>
              </div>
              <div class="operate-log-detail__row">
                <label>方法：</label>
                <span>
                  <Tag color={METHOD_COLORS[detailData.value.method] ?? 'default'}>
                    {detailData.value.method}
                  </Tag>
                  &nbsp;{detailData.value.url}
                </span>
              </div>
              <div class="operate-log-detail__row">
                <label>状态：</label>
                <span>
                  {detailData.value.status === 1 ? (
                    <Tag color="success">成功 ({detailData.value.duration}ms)</Tag>
                  ) : (
                    <Tag color="error">失败 ({detailData.value.duration}ms)</Tag>
                  )}
                </span>
              </div>
              <div class="operate-log-detail__row">
                <label>IP：</label>
                <span>{detailData.value.ip}</span>
              </div>
              <div class="operate-log-detail__row">
                <label>时间：</label>
                <span>{detailData.value.createdAt}</span>
              </div>
              {detailData.value.errorMsg && (
                <div class="operate-log-detail__row">
                  <label>错误：</label>
                  <span style="color:#ff4d4f">{detailData.value.errorMsg}</span>
                </div>
              )}
              <h4>请求参数</h4>
              <JsonView
                defaultUnfold
                data={safeParse(detailData.value.requestBody) ?? detailData.value.requestBody}
              />
              <h4>响应结果</h4>
              <JsonView
                defaultUnfold
                data={safeParse(detailData.value.responseBody) ?? detailData.value.responseBody}
              />
            </div>
          ) : null}
        </Drawer>
      </div>
    )
  }
})
