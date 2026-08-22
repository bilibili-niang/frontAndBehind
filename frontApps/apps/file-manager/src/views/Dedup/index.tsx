import { defineComponent, ref } from 'vue'
import { Button, Modal, message } from '@pkg/ui'
import { fileApi } from '@/api'
import './index.scss'

type DedupFile = {
  id: number
  name: string
  path: string
  size: number
  hash: string
}

type DedupGroup = {
  groupHash: string
  fileCount: number
  reclaimableBytes: number
  keeperId: number
  files: DedupFile[]
}

export default defineComponent({
  name: 'DedupView',
  setup() {
    const analyzing = ref(false)
    const executing = ref(false)
    const groups = ref<DedupGroup[]>([])
    const summary = ref({ groupCount: 0, duplicateFileCount: 0, reclaimableBytes: 0 })

    function formatBytes(bytes: number): string {
      if (!bytes) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let value = bytes
      let idx = 0
      while (value >= 1024 && idx < units.length - 1) {
        value /= 1024
        idx += 1
      }
      return `${value.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`
    }

    function groupHeader(group: DedupGroup): string {
      return `重复组（${group.fileCount} 个）- 可释放 ${formatBytes(group.reclaimableBytes)}`
    }

    function recalcSummary() {
      const groupCount = groups.value.length
      let duplicateFileCount = 0
      let reclaimableBytes = 0
      groups.value.forEach((group) => {
        duplicateFileCount += Math.max(0, group.files.length - 1)
        reclaimableBytes += group.reclaimableBytes
      })
      summary.value = { groupCount, duplicateFileCount, reclaimableBytes }
    }

    function setKeeper(group: DedupGroup, keeperId: number) {
      group.keeperId = keeperId
      group.reclaimableBytes = group.files.filter((item) => item.id !== keeperId).reduce((acc, item) => acc + item.size, 0)
      recalcSummary()
    }

    async function analyze() {
      analyzing.value = true
      try {
        const res = await fileApi.analyzeDedup()
        groups.value = res.groups || []
        summary.value = res.summary || { groupCount: 0, duplicateFileCount: 0, reclaimableBytes: 0 }
        message.success('重复分析完成')
      } catch {
        message.error('分析失败')
      } finally {
        analyzing.value = false
      }
    }

    async function executeDedup() {
      if (groups.value.length === 0) return
      Modal.confirm({
        title: '确认移除重复文件？',
        content: `将移除 ${summary.value.duplicateFileCount} 个文件到垃圾桶，保留每组 1 个。`,
        async onOk() {
          executing.value = true
          try {
            const payload = groups.value.map((group) => ({
              groupHash: group.groupHash,
              keeperId: group.keeperId,
              removeIds: group.files.filter((item) => item.id !== group.keeperId).map((item) => item.id)
            }))
            const res = await fileApi.executeDedup(payload)
            message.success(`完成：成功 ${res.successCount}，失败 ${res.failedCount}`)
            await analyze()
          } catch {
            message.error('去重执行失败')
          } finally {
            executing.value = false
          }
        }
      })
    }

    return () => (
      <div class="dedup-page">
        <ice-card bordered={false}>
          <div class="dedup-toolbar">
            <ice-space>
              <Button type="primary" loading={analyzing.value} onClick={analyze}>仅分析重复文件</Button>
              <Button danger loading={executing.value} disabled={groups.value.length === 0} onClick={executeDedup}>
                单独执行删除（移入垃圾桶）
              </Button>
            </ice-space>
            <div class="dedup-summary">
              <span>重复组：{summary.value.groupCount}</span>
              <span>重复文件：{summary.value.duplicateFileCount}</span>
              <span>预计释放：{formatBytes(summary.value.reclaimableBytes)}</span>
            </div>
          </div>

          <ice-alert
            message="分析与删除是分离操作：点击“仅分析重复文件”不会删除任何文件；删除仅在“单独执行删除（移入垃圾桶）”确认后发生。"
            type="info"
            show-icon
            class="dedup-alert"
          />

          {groups.value.length > 0 && (
            <ice-collapse class="dedup-groups">
              {groups.value.map((group) => (
                <ice-collapse-panel key={group.groupHash} header={groupHeader(group)}>
                  <ice-table data-source={group.files} pagination={false} row-key="id" size="small">
                    <ice-table-column title="保留" key="keeper" width={80}
                      v-slots={{
                        default: ({ record }: any) => (
                          <ice-radio checked={group.keeperId === record.id} onChange={() => setKeeper(group, record.id)} />
                        )
                      }}
                    />
                    <ice-table-column title="文件名" data-index="name" key="name" />
                    <ice-table-column title="路径" key="path"
                      v-slots={{
                        default: ({ record }: any) => `${record.path}\${record.name}`
                      }}
                    />
                    <ice-table-column title="大小" key="size" width={120}
                      v-slots={{
                        default: ({ record }: any) => formatBytes(record.size)
                      }}
                    />
                  </ice-table>
                </ice-collapse-panel>
              ))}
            </ice-collapse>
          )}
        </ice-card>
      </div>
    )
  }
})
