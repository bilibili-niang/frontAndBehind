import { defineComponent, computed, PropType } from 'vue'
import { useIndexingStore } from '@/stores/indexing'
import { CATEGORY_CONFIGS, type FileCategory } from '@/utils/fileCategory'
import {
  FolderOutlined,
  StarOutlined,
  ClockCircleOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  CustomerServiceOutlined,
  FileTextOutlined,
  CodeOutlined,
  FileZipOutlined,
  SettingOutlined
} from '@ant-design/icons-vue'
import { Badge } from '@pkg/ui'
import './index.scss'

interface CategoryItem {
  key: FileCategory
  label: string
  icon: string
  count: number
  color: string
}

function getIconComponent(icon: string) {
  const iconMap: Record<string, any> = {
    'folder': FolderOutlined,
    'picture': PictureOutlined,
    'video': VideoCameraOutlined,
    'audio': CustomerServiceOutlined,
    'file-text': FileTextOutlined,
    'code': CodeOutlined,
    'zip': FileZipOutlined,
    'setting': SettingOutlined
  }
  return iconMap[icon] || FolderOutlined
}

export default defineComponent({
  name: 'CategoryList',

  props: {
    modelValue: {
      type: String as PropType<FileCategory>,
      default: 'all'
    },
    showAllItem: {
      type: Boolean,
      default: true
    },
    showExtraItems: {
      type: Boolean,
      default: false
    }
  },

  emits: ['update:modelValue', 'select', 'select-favorite', 'select-recent'],

  setup(props, { emit }) {
    const indexingStore = useIndexingStore()
    const counts = computed(() => indexingStore.fileCounts)

    const keyMapping: Record<string, string> = {
      'image': 'images',
      'video': 'videos',
      'audio': 'audio',
      'document': 'documents',
      'code': 'code',
      'archive': 'archives',
      'executable': 'executables'
    }

    const categories = computed<CategoryItem[]>(() => {
      const allCount = counts.value.all || 0

      const items: CategoryItem[] = []

      if (props.showAllItem) {
        items.push({
          key: 'all',
          label: '全部文件',
          icon: 'folder',
          count: allCount,
          color: 'var(--ice-color-primary)'
        })
      }

      CATEGORY_CONFIGS.forEach(config => {
        items.push({
          key: config.key,
          label: config.label,
          icon: config.icon,
          count: counts.value[keyMapping[config.key] as keyof typeof counts.value] || 0,
          color: config.color
        })
      })

      return items
    })

    function handleSelect(category: FileCategory): void {
      emit('update:modelValue', category)
      emit('select', category)
    }

    function handleFavorite(): void {
      emit('select-favorite')
    }

    function handleRecent(): void {
      emit('select-recent')
    }

    const selectedKey = computed(() => props.modelValue)

    const menuItems = computed(() => {
      const items: any[] = []

      categories.value.forEach(category => {
        const IconComponent = getIconComponent(category.icon)
        const isSelected = selectedKey.value === category.key
        items.push({
          key: category.key,
          label: (
            <div
              class={[
                'category-menu-item',
                'category-menu-item--category',
                isSelected && 'category-menu-item--selected'
              ]}
            >
              <IconComponent class="category-menu-item__icon" style={category.color && !isSelected ? { color: category.color } : undefined} />
              <span class="category-label">{category.label}</span>
              <Badge
                count={category.count}
                class="category-menu-item__badge"
              />
            </div>
          )
        })
      })

      if (props.showExtraItems) {
        items.push({ type: 'divider' as const, key: 'divider-1' })

        items.push({
          key: 'favorite',
          label: (
            <div class="category-menu-item category-menu-item--favorite">
              <StarOutlined class="category-menu-item__icon" />
              <span class="category-label">收藏夹</span>
            </div>
          )
        })

        items.push({
          key: 'recent',
          label: (
            <div class="category-menu-item category-menu-item--recent">
              <ClockCircleOutlined class="category-menu-item__icon" />
              <span class="category-label">最近访问</span>
            </div>
          )
        })
      }

      return items
    })

    function handleMenuClick({ key }: { key: string }) {
      if (key === 'favorite') {
        handleFavorite()
      } else if (key === 'recent') {
        handleRecent()
      } else {
        handleSelect(key as FileCategory)
      }
    }

    return () => (
      <div class="category-list">
        <ice-menu
          selectedKeys={[props.modelValue]}
          onClick={handleMenuClick}
          class="category-menu"
          items={menuItems.value}
        />
      </div>
    )
  }
})
