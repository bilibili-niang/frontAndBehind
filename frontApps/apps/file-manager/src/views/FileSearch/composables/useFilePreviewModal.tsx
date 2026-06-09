import { ref } from 'vue'
import { Button, Descriptions, Tabs, message } from '@pkg/ui'
import useModal from '@pkg/core/src/hooks/useModal'
import { fileApi } from '@/api'
import FilePreviewVideoPlayer from '@/components/FilePreviewVideoPlayer'

interface FileItem {
  id: number
  name: string
  path: string
  extension: string
  size: number
  modified_time: string
  created_time?: string
}

interface UseFilePreviewModalOptions {
  openImagePreview?: (filePath: string) => void
  openMediaPlayer?: (filePath: string, fileSize?: number) => void
  openFile: (file: FileItem) => void | Promise<void>
}

interface ViewerContext {
  fullPath: string
  ext: string
  file: FileItem
}

const PREVIEW_STYLES = {
  modalRoot: {
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
    overflow: 'hidden',
    background: '#000'
  },
  tabPane: {
    height: '100%',
    overflow: 'hidden',
    padding: 0 as any
  },
  previewContent: {
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
    overflow: 'hidden'
  },
  mediaContainer: {
    flex: '1 1 auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 0,
    overflow: 'hidden',
    background: '#000'
  }
} as const

function resolveFullPath(file: FileItem): string {
  const rawPath = String(file.path || '').trim()
  const name = String(file.name || '').trim()
  if (!rawPath) return ''
  if (!name) return rawPath
  const normalizedPath = rawPath.replace(/[/\\]+/g, '\\').toLowerCase()
  const normalizedName = name.replace(/[/\\]+/g, '\\').toLowerCase()
  if (normalizedPath.endsWith(`\\${normalizedName}`) || normalizedPath === normalizedName) {
    return rawPath
  }
  return `${rawPath}\\${name}`
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let unitIndex = 0
  let value = bytes
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex++
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`
}

function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString('zh-CN') + ' ' + date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

function detectViewerType(ext: string, openConfig?: { open_method: string; internal_viewer: string | null } | null): string {
  const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico']
  const videoExtensions = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']
  const audioExtensions = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a']

  if (!openConfig || openConfig.open_method !== 'internal') {
    if (imageExtensions.includes(ext)) return 'image'
    if (['pdf'].includes(ext)) return 'pdf'
    if (['docx'].includes(ext)) return 'docx'
    if ([...videoExtensions, ...audioExtensions].includes(ext)) return 'media'
    return 'editor'
  }
  return openConfig.internal_viewer || (imageExtensions.includes(ext) ? 'image' : 'editor')
}

async function renderImageViewer(ctx: ViewerContext) {
  const fileUrl = fileApi.getMediaUrl(ctx.fullPath)
  return (
    <img
      src={fileUrl}
      alt={ctx.file.name}
      style={{
        maxWidth: '90%',
        maxHeight: '95%',
        width: 'auto',
        height: 'auto',
        objectFit: 'contain' as const,
        boxShadow: '0 4px 24px rgba(0,0,0,0.4)'
      }}
      onLoad={(e) => {
        ;(e.target as HTMLImageElement).style.opacity = '1'
      }}
      onError={(e) => {
        const el = e.target as HTMLImageElement
        el.style.display = 'none'
        const parent = el.parentElement
        if (parent) {
          const fallback = document.createElement('div')
          fallback.style.cssText = `
            text-align: center; color: rgba(255,255,255,0.5);
            padding: 40px; font-size: 14px;
          `
          fallback.textContent = '图片加载失败'
          parent.appendChild(fallback)
        }
      }}
    />
  )
}

function renderPdfViewer(ctx: ViewerContext) {
  const fileUrl = fileApi.getMediaUrl(ctx.fullPath)
  return (
    <embed
      src={fileUrl}
      type="application/pdf"
      style={{
        width: '100%',
        height: 'calc(94vh - 180px)',
        border: 'none'
      }}
    />
  )
}

async function renderDocxViewer(ctx: ViewerContext) {
  try {
    const result = await fileApi.parseDocx(ctx.fullPath)
    if (result.html) {
      return (
        <div
          innerHTML={result.html}
          style={{
            background: '#fff',
            padding: 16,
            borderRadius: 8,
            maxHeight: 'calc(94vh - 200px)',
            width: '85%',
            overflow: 'auto'
          }}
        />
      )
    }
    return <div style={{ textAlign: 'center', color: '#999', padding: 40 }}>无法解析文档</div>
  } catch {
    message.error('加载文档失败')
    throw new Error('DOCX_LOAD_FAILED')
  }
}

function renderVideoViewer(ctx: ViewerContext) {
  const fileUrl = fileApi.getMediaUrl(ctx.fullPath)
  return (
    <FilePreviewVideoPlayer
      src={fileUrl}
      controls
      muted={false}
      autoplayOnHover={false}
      preload="metadata"
    />
  )
}

function renderAudioViewer(ctx: ViewerContext) {
  const fileUrl = fileApi.getMediaUrl(ctx.fullPath)
  return (
    <audio
      src={fileUrl}
      controls
      preload="metadata"
      style={{ width: '60%', maxWidth: 600 }}
    />
  )
}

async function renderTextViewer(ctx: ViewerContext) {
  try {
    if (!window.electronAPI?.readFile) {
      return <div style={{ textAlign: 'center', color: '#999', padding: 40 }}>无法预览此文件</div>
    }
    const result = await window.electronAPI.readFile(ctx.fullPath)
    if (!result.success) {
      return <div style={{ textAlign: 'center', color: '#999', padding: 40 }}>无法预览此文件</div>
    }
    return (
      <pre
        style={{
          background: '#1e1e1e',
          color: '#d4d4d4',
          padding: 16,
          borderRadius: 8,
          maxHeight: 'calc(94vh - 200px)',
          width: '80%',
          overflow: 'auto',
          fontFamily: "'Consolas','Monaco',monospace",
          fontSize: 13,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all'
        }}
      >
        {result.content || ''}
      </pre>
    )
  } catch {
    return <div style={{ textAlign: 'center', color: '#999', padding: 40 }}>无法预览此文件</div>
  }
}

function renderEmptyState() {
  return (
    <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>
      无法预览此文件
    </div>
  )
}

const VIEWER_RENDERERS: Record<string, (ctx: ViewerContext) => any> = {
  image: (ctx) => renderImageViewer(ctx),
  pdf: (ctx) => renderPdfViewer(ctx),
  docx: (ctx) => renderDocxViewer(ctx),
  editor: (ctx) => renderTextViewer(ctx)
}

const VIDEO_EXTENSIONS = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']

async function resolvePreviewContent(ctx: ViewerContext): Promise<any> {
  const renderer = VIEWER_RENDERERS[ctx.viewerType]
  if (renderer) return renderer(ctx)

  if (ctx.viewerType === 'media') {
    const isVideo = VIDEO_EXTENSIONS.includes(ctx.ext)
    return isVideo ? renderVideoViewer(ctx) : renderAudioViewer(ctx)
  }

  return renderEmptyState()
}

export function useFilePreviewModal(options: UseFilePreviewModalOptions) {
  const previewedFile = ref<FileItem | null>(null)
  const previewContent = ref<any>(null)
  const previewTab = ref<'preview' | 'info'>('preview')
  let previewModal: { close?: () => void } | null = null

  function openPreviewModal(file: FileItem): void {
    previewModal?.close?.()
    previewedFile.value = file
    previewTab.value = 'preview'

    previewModal = useModal({
      title: file.name,
      width: '90vw',
      style: { top: '3vh', maxWidth: '1600px', maxHeight: '94vh' },
      bodyStyle: {
        padding: 0,
        height: 'calc(94vh - 110px)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      },
      content: () => (
        <div style={PREVIEW_STYLES.modalRoot}>
          <Tabs
            activeKey={previewTab.value}
            onUpdate:activeKey={(value: string) => {
              previewTab.value = value as 'preview' | 'info'
            }}
            size="small"
            tabBarStyle={{ padding: '8px 16px', margin: 0 }}
            items={[
              {
                key: 'preview',
                label: '预览',
                children: (
                  <div style={PREVIEW_STYLES.tabPane}>
                    <div style={PREVIEW_STYLES.previewContent}>
                      <div style={PREVIEW_STYLES.mediaContainer}>
                        {previewContent.value ?? renderEmptyState()}
                      </div>
                    </div>
                  </div>
                )
              },
              {
                key: 'info',
                label: '信息',
                children: (
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="文件名">{previewedFile.value?.name}</Descriptions.Item>
                    <Descriptions.Item label="类型">{previewedFile.value?.extension?.toUpperCase()}</Descriptions.Item>
                    <Descriptions.Item label="大小">{formatFileSize(previewedFile.value?.size || 0)}</Descriptions.Item>
                    <Descriptions.Item label="修改时间">{formatDate(previewedFile.value?.modified_time || '')}</Descriptions.Item>
                    <Descriptions.Item label="路径">
                      <div class="file-path-break">{previewedFile.value?.path}</div>
                    </Descriptions.Item>
                  </Descriptions>
                )
              }
            ]}
          />
        </div>
      ),
      footer: () => (
        <div class="file-preview-modal-footer">
          <Button onClick={() => previewModal?.close?.()}>关闭</Button>
          <Button type="primary" onClick={() => options.openFile(file)}>打开文件</Button>
        </div>
      ),
      onCancel: () => previewModal?.close?.(),
      afterClose: () => {
        previewedFile.value = null
        previewContent.value = null
        previewTab.value = 'preview'
        previewModal = null
      }
    })
  }

  async function previewFile(file: FileItem): Promise<void> {
    if (!file?.path || !file.name) return

    const ctx: ViewerContext & { viewerType: string } = {
      fullPath: resolveFullPath(file),
      ext: String(file.extension || '').toLowerCase(),
      file,
      viewerType: ''
    }

    if (!ctx.fullPath) return

    const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico']
    if (imageExtensions.includes(ctx.ext) && options.openImagePreview) {
      options.openImagePreview(ctx.fullPath)
      return
    }

    let openConfig: { open_method: string; internal_viewer: string | null } | null = null
    try {
      const response = await fileApi.getOpenConfig(ctx.ext)
      if (response?.success) openConfig = response.config as any
    } catch {}

    ctx.viewerType = detectViewerType(ctx.ext, openConfig)

    if (ctx.viewerType === 'media' && options.openMediaPlayer) {
      options.openMediaPlayer(ctx.fullPath, file.size)
      return
    }

    try {
      previewContent.value = await resolvePreviewContent(ctx)
      openPreviewModal(file)
    } catch {
      // DOCX 加载失败时已内部处理 message.error，此处静默
    }
  }

  function dispose() {
    previewModal?.close?.()
    previewModal = null
  }

  return { previewFile, dispose }
}
