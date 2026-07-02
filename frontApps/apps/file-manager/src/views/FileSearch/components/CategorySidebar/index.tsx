import {
  defineComponent,
  computed,
  PropType,
  watch
} from 'vue'
import {
  CATEGORY_CONFIGS,
  type FileCategory
} from '@/utils/fileCategory'
import {useIndexingStore} from '@/stores/indexing'
import { Menu, Badge } from '@pkg/ui'
import { FolderOutlined, StarOutlined, ClockCircleOutlined } from '@ant-design/icons-vue'

interface CategoryItem {
  key: FileCategory
  label: string
  icon: string
  count: number
  color: string
}

export default defineComponent({
  name: 'CategorySidebar',

  props: {
    modelValue: {
      type: String as PropType<FileCategory>,
      default: 'all'
    },
    showExtraItems: {
      type: Boolean,
      default: true
    }
  },

  emits: ['update:modelValue', 'select', 'select-favorite', 'select-recent'],

  setup(props, {emit}) {
    const indexingStore = useIndexingStore()
    const counts = computed(() => indexingStore.fileCounts)

    const categories = computed<CategoryItem[]>(() => {
      const allCount = counts.value.all || 0
      const keyMapping: Record<string, string> = {
        'image': 'images',
        'video': 'videos',
        'audio': 'audio',
        'document': 'documents',
        'code': 'code',
        'archive': 'archives',
        'executable': 'executables'
      }

      return [
        {
          key: 'all',
          label: '全部文件',
          icon: 'folder',
          count: allCount,
          color: '#1976D2'
        },
        ...CATEGORY_CONFIGS.map(config => ({
          key: config.key,
          label: config.label,
          icon: config.icon,
          count: counts.value[keyMapping[config.key] as keyof typeof counts.value] || 0,
          color: config.color
        }))
      ]
    })

    function handleSelect(category: FileCategory): void {
      emit('update:modelValue', category)
      emit('select', category)
    }

    watch(() => indexingStore.fileCounts, (newCounts) => {
      console.log('[CategorySidebar] File counts updated from store:', newCounts)
    }, {immediate: true})

    return () => (
      <div class="category-sidebar">
        <Menu
          v-model:selectedKeys={[props.modelValue]}
          mode="inline"
          class="category-menu"
        >
          {categories.value.map(item => (
            <Menu.Item
              key={item.key}
              onClick={() => handleSelect(item.key)}
              class={[
                'category-item',
                props.modelValue === item.key && 'category-item--selected'
              ]}
            >
              {{
                icon: () => <FolderOutlined class="category-item__icon" style={item.color && props.modelValue !== item.key ? { color: item.color } : undefined} />,
                default: () => (
                  <span class="category-label">
                    {item.label}
                    <Badge count={item.count} class="category-count" />
                  </span>
                )
              }}
            </Menu.Item>
          ))}

          {props.showExtraItems && (
            <>
              <Menu.Divider class="my-2" />

              <Menu.Item
                key="favorite"
                onClick={() => emit('select-favorite', null)}
                class="category-item category-item--extra"
              >
                {{
                  icon: () => <StarOutlined class="category-item__icon category-item__icon--favorite" />,
                  default: () => '收藏夹'
                }}
              </Menu.Item>

              <Menu.Item
                key="recent"
                onClick={() => emit('select-recent', null)}
                class="category-item category-item--extra"
              >
                {{
                  icon: () => <ClockCircleOutlined class="category-item__icon category-item__icon--recent" />,
                  default: () => '最近访问'
                }}
              </Menu.Item>
            </>
          )}
        </Menu>
      </div>
    )
  }
})
