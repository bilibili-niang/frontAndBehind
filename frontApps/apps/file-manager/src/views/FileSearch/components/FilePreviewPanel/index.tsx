import { defineComponent, ref, PropType, watch, computed } from 'vue'
import {
  PictureOutlined,
  VideoCameraOutlined,
  CustomerServiceOutlined,
  FilePdfOutlined,
  FileOutlined,
  FileZipOutlined,
  CodeOutlined,
  FileTextOutlined,
  MinusOutlined,
  CloseOutlined,
  EyeOutlined,
  InfoCircleOutlined
} from '@ant-design/icons-vue'
import { Badge } from '@pkg/ui'
import { Button } from '@pkg/ui'

/**
 * 预览文件信息接口
 */
export interface PreviewFileInfo {
  id: number
  name: string
  path: string
  extension: string
  size: number
  modified_time: string
  created_time: string
}

/**
 * FilePreviewPanel 组件 Props
 */
export interface FilePreviewPanelProps {
  modelValue: boolean
  file?: PreviewFileInfo | null
  content?: string
  width?: number
  minWidth?: number
  maxWidth?: number
}

/**
 * FilePreviewPanel 组件 Emits
 */
export interface FilePreviewPanelEmits {
  (e: 'update:modelValue', value: boolean): void
  (e: 'close'): void
  (e: 'resize', width: number): void
  (e: 'preview-file', file: PreviewFileInfo): void
}

/**
 * 文件预览面板组件
 */
export default defineComponent({
  name: 'FilePreviewPanel',

  props: {
    modelValue: {
      type: Boolean,
      default: false
    },
    file: {
      type: Object as PropType<PreviewFileInfo>,
      default: null
    },
    content: {
      type: String,
      default: ''
    },
    width: {
      type: Number,
      default: 350
    },
    minWidth: {
      type: Number,
      default: 250
    },
    maxWidth: {
      type: Number,
      default: 600
    }
  },

  emits: ['update:modelValue', 'close', 'resize', 'preview-file'],

  setup(props, { emit }) {
    const panelWidth = ref(props.width)
    const isResizing = ref(false)
    const activeTab = ref<'preview' | 'info'>('preview')
    let resizeStartX = 0
    let resizeStartWidth = 0

    const formattedSize = computed(() => {
      if (!props.file) return ''
      return formatFileSize(props.file.size)
    })

    const formattedModifiedTime = computed(() => {
      if (!props.file?.modified_time) return ''
      return new Date(props.file.modified_time).toLocaleString('zh-CN')
    })

    const formattedCreatedTime = computed(() => {
      if (!props.file?.created_time) return ''
      return new Date(props.file.created_time).toLocaleString('zh-CN')
    })

    function startResize(event: MouseEvent): void {
      isResizing.value = true
      resizeStartX = event.clientX
      resizeStartWidth = panelWidth.value
      document.addEventListener('mousemove', handleResize)
      document.addEventListener('mouseup', stopResize)
      event.preventDefault()
    }

    function handleResize(event: MouseEvent): void {
      if (!isResizing.value) return
      const deltaX = event.clientX - resizeStartX
      let newWidth = resizeStartWidth - deltaX
      newWidth = Math.max(props.minWidth, Math.min(props.maxWidth, newWidth))
      panelWidth.value = newWidth
      emit('resize', newWidth)
    }

    function stopResize(): void {
      isResizing.value = false
      document.removeEventListener('mousemove', handleResize)
      document.removeEventListener('mouseup', stopResize)
    }

    function handleClose(): void {
      emit('update:modelValue', false)
      emit('close')
    }

    function handleTitleDoubleClick(): void {
      if (panelWidth.value === props.minWidth) {
        panelWidth.value = props.width
        emit('resize', props.width)
      } else {
        panelWidth.value = props.minWidth
        emit('resize', props.minWidth)
      }
    }

    watch(() => props.modelValue, (newVal) => {
      if (newVal && props.file) {
        activeTab.value = 'preview'
      }
    })

    return () => (
      <div
        class={['file-preview-panel', { 'file-preview-panel--visible': props.modelValue }]}
        style={{ width: `${panelWidth.value}px` }}
      >
        {/* 标题栏 */}
        <div class="preview-header" onDblclick={handleTitleDoubleClick}>
          <div class="preview-title">
            {getFileIconComponent(props.file?.extension || '')}
            <span class="title-text" style={{ marginLeft: '8px' }}>{props.file?.name || '预览'}</span>
          </div>

          <div class="preview-actions">
            <Button
              type="text"
              size="small"
              title="最小化"
              onClick={() => {
                panelWidth.value = props.minWidth
                emit('resize', props.minWidth)
              }}
            >
              <MinusOutlined />
            </Button>
            <Button
              type="text"
              size="small"
              title="关闭"
              onClick={handleClose}
            >
              <CloseOutlined />
            </Button>
          </div>

          {/* 拖拽手柄 */}
          <div
            class={['resize-handle', { 'resize-handle--active': isResizing.value }]}
            onMousedown={startResize}
          />
        </div>

        {/* Tab 切换栏 */}
        <div class="preview-tabs">
          <Badge dot={activeTab.value === 'preview'}>
            <button
              class={['tab-btn', { 'tab-btn--active': activeTab.value === 'preview' }]}
              onClick={() => (activeTab.value = 'preview')}
            >
              <EyeOutlined style={{ marginRight: '4px' }} />
              预览
            </button>
          </Badge>
          <Badge dot={activeTab.value === 'info'}>
            <button
              class={['tab-btn', { 'tab-btn--active': activeTab.value === 'info' }]}
              onClick={() => (activeTab.value = 'info')}
            >
              <InfoCircleOutlined style={{ marginRight: '4px' }} />
              信息
            </button>
          </Badge>
        </div>

        {/* 内容区域 */}
        <div class="preview-content">
          {activeTab.value === 'preview' && (
            <div class="preview-tab-content" v-html={props.content || '<div class="empty-hint">选择一个文件以预览</div>'} />
          )}

          {activeTab.value === 'info' && props.file && (
            <div class="info-tab-content">
              <div class="info-row">
                <span class="info-label">文件名</span>
                <span class="info-value">{props.file.name}</span>
              </div>
              <div class="info-row">
                <span class="info-label">类型</span>
                <span class="info-value">{props.file.extension.toUpperCase()}</span>
              </div>
              <div class="info-row">
                <span class="info-label">大小</span>
                <span class="info-value">{formattedSize.value}</span>
              </div>
              <div class="info-row">
                <span class="info-label">修改时间</span>
                <span class="info-value">{formattedModifiedTime.value}</span>
              </div>
              <div class="info-row">
                <span class="info-label">创建时间</span>
                <span class="info-value">{formattedCreatedTime.value}</span>
              </div>
              <div class="info-row">
                <span class="info-label">路径</span>
                <span class="info-value info-value--path">{props.file.path}</span>
              </div>
            </div>
          )}
        </div>

        {/* 底部状态栏 */}
        {props.file && (
          <div class="preview-footer">
            <span>{formattedSize.value}</span>
            <span>•</span>
            <span>修改于 {formattedModifiedTime.value}</span>
          </div>
        )}
      </div>
    )
  }
})

/**
 * 根据文件扩展名获取图标组件
 */
function getFileIconComponent(extension: string) {
  const ext = extension.toLowerCase()
  const iconStyle = { fontSize: '18px', marginRight: '8px' }

  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'].includes(ext)) {
    return <PictureOutlined style={iconStyle} />
  }
  if (['mp4', 'avi', 'mkv', 'mov', 'wmv'].includes(ext)) {
    return <VideoCameraOutlined style={iconStyle} />
  }
  if (['mp3', 'wav', 'flac', 'aac'].includes(ext)) {
    return <CustomerServiceOutlined style={iconStyle} />
  }
  if (['pdf'].includes(ext)) {
    return <FilePdfOutlined style={iconStyle} />
  }
  if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext)) {
    return <FileTextOutlined style={iconStyle} />
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <FileZipOutlined style={iconStyle} />
  }
  if (['js', 'ts', 'vue', 'py', 'java', 'go', 'rs'].includes(ext)) {
    return <CodeOutlined style={iconStyle} />
  }

  return <FileOutlined style={iconStyle} />
}

/**
 * 格式化文件大小
 */
function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024
    i++
  }
  return `${bytes.toFixed(1)} ${units[i]}`
}
