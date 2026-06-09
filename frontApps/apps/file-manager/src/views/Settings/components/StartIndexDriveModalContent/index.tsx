import { computed, defineComponent, type Ref } from 'vue'
import { Alert, Cascader, Empty } from '@pkg/ui'

interface StartIndexDriveModalContentOptions {
  loadingDrives: Ref<boolean>
  directoryTreeOptions: Ref<any[]>
  selectedPaths: Ref<string[]>
  onLoadDirectoryChildren: (selectedOptions: any[]) => Promise<void>
  onUpdateSelectedPaths: (paths: string[]) => void
}

export function createStartIndexDriveModalContent(options: StartIndexDriveModalContentOptions) {
  return defineComponent({
    name: 'StartIndexDriveModalContent',
    setup() {
      return () => (
        <div
          class="start-index-modal-content"
          style="min-height: 120px; display: flex; flex-direction: column;"
        >
          <Alert
            message="可多选目录，确认后将按所选目录开始索引"
            type="info"
            showIcon
            class="start-index-alert"
            style="margin-bottom: 12px;"
          />

          <Cascader
            class="start-index-cascader"
            style="width: 100%; margin-top: 8px;"
            value={computed(() => options.selectedPaths.value.map((p) => [p])).value}
            options={options.directoryTreeOptions.value}
            multiple
            loadData={options.onLoadDirectoryChildren}
            changeOnSelect
            placeholder={options.loadingDrives.value ? '正在加载目录...' : '请选择要扫描的目录（可多选）'}
            onChange={(valuePaths: any[]) => {
              const values = (Array.isArray(valuePaths) ? valuePaths : [])
                .map((pathItem: any) => {
                  const arr = Array.isArray(pathItem) ? pathItem : []
                  return String(arr[arr.length - 1] || '').trim()
                })
                .filter(Boolean)
              options.onUpdateSelectedPaths(Array.from(new Set(values)))
            }}
          />

          {!options.loadingDrives.value && options.directoryTreeOptions.value.length === 0 ? (
            <Empty description="未检测到可用目录" />
          ) : null}
        </div>
      )
    },
  })
}
