import { defineComponent, computed, type PropType, type Ref } from 'vue'
import { Button, Spin, Switch } from '@pkg/ui'
import { Cascader, Form } from 'ant-design-vue'
import './index.scss'

export default defineComponent({
  name: 'FileSearchExtraSettingsContent',
  props: {
    enablePersistFiltersRef: {
      type: Object as PropType<Ref<boolean>>,
      required: true
    },
    selectedDirectoriesRef: {
      type: Object as PropType<Ref<string[]>>,
      required: true
    },
    excludedDirectoriesRef: {
      type: Object as PropType<Ref<string[]>>,
      required: true
    },
    directoryOptionsRef: {
      type: Object as PropType<Ref<Array<{ label: string; value: string }>>>,
      required: true
    },
    onDirectorySearch: {
      type: Function as PropType<(keyword: string) => void>,
      required: true
    },
    onPickDirectory: {
      type: Function as PropType<() => void>,
      required: true
    },
    directoryTreeOptionsRef: {
      type: Object as PropType<Ref<any[]>>,
      required: true
    },
    onLoadDirectoryChildren: {
      type: Function as PropType<(selectedOptions: any[]) => Promise<void>>,
      required: true
    },
    loadingRef: {
      type: Object as PropType<Ref<boolean>>,
      required: true
    }
  },
  setup(props) {
    const cascaderValue = computed(() => {
      return (props.selectedDirectoriesRef.value || [])
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .map((fullPath) => {
          const normalized = fullPath.replace(/\//g, '\\')
          const parts = normalized.split('\\').filter(Boolean)
          if (parts.length === 0) return []
          const root = parts[0].endsWith(':') ? parts[0] : parts[0]
          const chain: string[] = [root]
          let current = root.length === 2 && root[1] === ':' ? `${root}\\` : root
          for (let i = 1; i < parts.length; i++) {
            current = current.endsWith('\\') ? `${current}${parts[i]}` : `${current}\\${parts[i]}`
            chain.push(current)
          }
          return chain
        })
        .filter((arr) => arr.length > 0)
    })

    const excludedCascaderValue = computed(() => {
      return (props.excludedDirectoriesRef.value || [])
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .map((fullPath) => {
          const normalized = fullPath.replace(/\//g, '\\')
          const parts = normalized.split('\\').filter(Boolean)
          if (parts.length === 0) return []
          const root = parts[0].endsWith(':') ? parts[0] : parts[0]
          const chain: string[] = [root]
          let current = root.length === 2 && root[1] === ':' ? `${root}\\` : root
          for (let i = 1; i < parts.length; i++) {
            current = current.endsWith('\\') ? `${current}${parts[i]}` : `${current}\\${parts[i]}`
            chain.push(current)
          }
          return chain
        })
        .filter((arr) => arr.length > 0)
    })

    return () => (
      <div class="file-search-extra-settings-content">
        <Spin spinning={props.loadingRef.value}>
          <Form layout="vertical">
            <Form.Item label="筛选条件持久化">
              <Switch
                checked={props.enablePersistFiltersRef.value}
                disabled={props.loadingRef.value}
                onUpdate:checked={(value: boolean) => { props.enablePersistFiltersRef.value = value }}
              />
              <span class="ml-2 hint-text">开启后自动把扩展筛选条件保存到本地数据库</span>
            </Form.Item>

            <Form.Item label="文件目录过滤（可多选）">
              <div class="directory-picker-actions">
                <Button size="small" disabled={props.loadingRef.value} onClick={() => props.onPickDirectory()}>
                  选择目录
                </Button>
              </div>
              <Cascader
                value={cascaderValue.value}
                options={props.directoryTreeOptionsRef.value}
                popupClassName="file-search-directory-cascader-popup"
                multiple
                loadData={props.onLoadDirectoryChildren}
                changeOnSelect
                placeholder="级联选择目录（盘符 -> 子目录）"
                onChange={(valuePaths: any[]) => {
                  const values = (Array.isArray(valuePaths) ? valuePaths : [])
                    .map((pathItem: any) => {
                      const arr = Array.isArray(pathItem) ? pathItem : []
                      const last = arr[arr.length - 1]
                      return String(last || '').trim()
                    })
                    .filter(Boolean)
                  props.selectedDirectoriesRef.value = Array.from(new Set(values))
                }}
              />
              <div class="directory-help-text">说明：只显示所选目录下的文件，多个目录按“或”关系过滤。</div>
            </Form.Item>

            <Form.Item label="文件目录排除（可多选）">
              <div class="directory-picker-actions">
                <Button size="small" disabled={props.loadingRef.value} onClick={() => props.onPickDirectory()}>
                  选择目录
                </Button>
              </div>
              <Cascader
                value={excludedCascaderValue.value}
                options={props.directoryTreeOptionsRef.value}
                popupClassName="file-search-directory-cascader-popup"
                multiple
                loadData={props.onLoadDirectoryChildren}
                changeOnSelect
                placeholder="级联选择要排除的目录（盘符 -> 子目录）"
                onChange={(valuePaths: any[]) => {
                  const values = (Array.isArray(valuePaths) ? valuePaths : [])
                    .map((pathItem: any) => {
                      const arr = Array.isArray(pathItem) ? pathItem : []
                      const last = arr[arr.length - 1]
                      return String(last || '').trim()
                    })
                    .filter(Boolean)
                  props.excludedDirectoriesRef.value = Array.from(new Set(values))
                }}
              />
              <div class="directory-help-text">说明：排除目录下文件不会出现在结果中，多个目录按“或”关系排除。</div>
            </Form.Item>
          </Form>
        </Spin>
      </div>
    )
  }
})
