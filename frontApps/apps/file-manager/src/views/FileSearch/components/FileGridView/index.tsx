import { defineComponent, ref, computed, type PropType } from 'vue'
import { Tooltip, UiAntIcon } from '@pkg/ui'
import FileIcon from '@/components/FileIcon/index.vue'
import FilePreviewVideoPlayer from '@/components/FilePreviewVideoPlayer'
import { fileApi } from '@/api'
import { isImageFile, isVideoFile, formatFileSize, formatDuration } from '../../constants'
import { resolveFullPath } from '../../utils'
import type { FileItem } from '../../types'

export default defineComponent({
  name: 'FileGridView',
  props: {
    files: { type: Array as PropType<FileItem[]>, required: true },
    gridColumns: { type: Number, required: true },
    multiSelectEnabled: { type: Boolean, required: true },
    selectedRowKeys: { type: Array as PropType<number[]>, required: true },
    onToggleGridItemSelect: { type: Function as PropType<(file: FileItem, event?: MouseEvent) => void>, required: true },
    onPreviewFile: { type: Function as PropType<(file: FileItem) => void>, required: true },
    onOpenWithSystem: { type: Function as PropType<(file: FileItem) => Promise<void>>, required: true },
    onOpenInExplorer: { type: Function as PropType<(file: FileItem) => void>, required: true },
    onDeleteFile: { type: Function as PropType<(file: FileItem) => void>, required: true }
  },
  setup(props) {
    const FileGridItem = defineComponent({
      name: 'FileGridItem',
      props: { file: { type: Object as PropType<FileItem>, required: true } },
      setup(itemProps) {
        const itemRef = ref<HTMLElement | null>(null)
        const imgLoaded = ref(false)
        const imgError = ref(false)
        const videoPlayerRef = ref<any>(null)
        const isVideoPlaying = ref(false)
        const videoDuration = ref(0)
        const videoCurrentTime = ref(0)
        const isItemSelected = computed(() => props.selectedRowKeys.includes(Number(itemProps.file.id)))
        const isImage = computed(() => isImageFile(itemProps.file.extension))
        const isVideo = computed(() => isVideoFile(itemProps.file.extension))
        const mediaUrl = computed(() => {
          // 优先使用缩略图 URL
          if (itemProps.file.thumbnail?.url) {
            return itemProps.file.thumbnail.url
          }
          // 兜底使用原始文件路径
          const fullPath = resolveFullPath(itemProps.file)
          return fullPath ? fileApi.getMediaUrl(fullPath) : ''
        })

        const syncVideoPlayingStatus = () => {
          // 优先从 Plyr 播放器获取状态
          const player = videoPlayerRef.value?.getPlayer?.()
          if (player) {
            isVideoPlaying.value = !player.paused
            videoDuration.value = Number.isFinite(player.duration) ? player.duration : 0
            videoCurrentTime.value = Number.isFinite(player.currentTime) ? player.currentTime : 0
            return
          }
          // 回退到原生 video
          const videoEl = itemRef.value?.querySelector('video') as HTMLVideoElement | null
          if (videoEl) {
            isVideoPlaying.value = !videoEl.paused
            videoDuration.value = Number.isFinite(videoEl.duration) ? videoEl.duration : 0
            videoCurrentTime.value = Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0
          }
        }

        const updateVideoProgressFromEvent = (payload: Event | HTMLVideoElement) => {
          const el = payload instanceof HTMLVideoElement
            ? payload
            : (payload.target as HTMLVideoElement)
          if (!el) return
          videoCurrentTime.value = Number.isFinite(el.currentTime) ? el.currentTime : 0
          videoDuration.value = Number.isFinite(el.duration) ? el.duration : videoDuration.value
        }

        const onProgressInput = (e: Event) => {
          const next = Number((e.target as HTMLInputElement).value || 0)
          // 优先通过 Plyr 设置时间
          const player = videoPlayerRef.value?.getPlayer?.()
          if (player && Number.isFinite(next)) {
            try {
              player.currentTime = next
              videoCurrentTime.value = next
              return
            } catch {}
          }
          // 回退到原生 video
          const videoEl = itemRef.value?.querySelector('video') as HTMLVideoElement | null
          if (!videoEl || !Number.isFinite(next)) return
          try {
            videoEl.currentTime = next
            videoCurrentTime.value = next
          } catch {}
        }

        const toggleCardVideoPlayback = () => {
          // 优先使用封装组件暴露的方法（内部已处理 preload=none 的 load 兜底）
          const wrappedPlay = videoPlayerRef.value?.play
          const wrappedPause = videoPlayerRef.value?.pause
          const player = videoPlayerRef.value?.getPlayer?.()
          if (player && typeof wrappedPlay === 'function' && typeof wrappedPause === 'function') {
            if (player.paused) {
              wrappedPlay()
            } else {
              wrappedPause()
            }
            // 延迟同步状态，因为 Plyr 的 play/pause 是异步的
            setTimeout(syncVideoPlayingStatus, 50)
            return
          }
          // 回退到原生 video
          const videoEl = itemRef.value?.querySelector('video') as HTMLVideoElement | null
          if (!videoEl) return
          if (videoEl.paused) {
            const result = videoEl.play()
            if (result && typeof result.catch === 'function') {
              result.then(syncVideoPlayingStatus).catch(syncVideoPlayingStatus)
            }
            syncVideoPlayingStatus()
          } else {
            videoEl.pause()
            syncVideoPlayingStatus()
          }
          requestAnimationFrame(syncVideoPlayingStatus)
        }

        return () => {
          const file = itemProps.file
          const ext = file.extension?.toLowerCase() || ''
          return (
            <div
              ref={itemRef}
              class={['fm-grid-item', { 'fm-grid-item--selected': isItemSelected.value, 'fm-grid-item--video': isVideo.value }]}
              tabindex="0"
              onClick={(e) => {
                if (props.multiSelectEnabled) {
                  props.onToggleGridItemSelect(file, e)
                } else if (!isVideo.value) {
                  props.onPreviewFile(file)
                }
              }}
              onKeydown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                if (props.multiSelectEnabled) {
                  props.onToggleGridItemSelect(file)
                } else if (!isVideo.value) {
                  props.onPreviewFile(file)
                }
              }}
            >
              {props.multiSelectEnabled && <div class="fm-grid-item__check"><span class={['fm-grid-item__checkbox', { 'fm-grid-item__checkbox--checked': isItemSelected.value }]}/></div>}
              <div class="fm-grid-item__thumb">
                {isImage.value && mediaUrl.value ? (
                  <>
                    {!imgLoaded.value && !imgError.value && <div class="fm-grid-item__skeleton"/>}
                    {imgError.value ? <div class="fm-grid-item__icon-fallback"><FileIcon extension={ext} size={32}/></div> : (
                      <img
                        class="fm-grid-item__image"
                        src={mediaUrl.value}
                        alt={file.name}
                        loading="lazy"
                        onClick={(e) => {
                          e.stopPropagation()
                          props.onPreviewFile(file)
                        }}
                        onLoad={() => { imgLoaded.value = true }}
                        onError={() => { imgError.value = true; imgLoaded.value = true }}
                      />
                    )}
                  </>
                ) : isVideo.value && mediaUrl.value ? (
                  <FilePreviewVideoPlayer
                    ref={videoPlayerRef}
                    src={mediaUrl.value}
                    autoplayOnHover={false}
                    muted={false}
                    loop={true}
                    controls={false}
                    preload="metadata"
                    playDelayMs={100}
                    stopOnLeave={true}
                    onPlay={syncVideoPlayingStatus}
                    onPause={syncVideoPlayingStatus}
                    onTimeupdate={updateVideoProgressFromEvent}
                    onLoadedmetadata={updateVideoProgressFromEvent}
                  />
                ) : <div class="fm-grid-item__icon-fallback"><FileIcon extension={ext} size={32}/></div>}
              </div>
              <div class="fm-grid-item__info">
                <div class="fm-grid-item__name" title={file.name}>{file.name}</div>
                <div class="fm-grid-item__meta">
                  <span>{formatFileSize(file.size)}</span>
                  {isVideo.value && videoDuration.value > 0 ? (
                    <span> · {formatDuration(videoDuration.value)}</span>
                  ) : null}
                </div>
              </div>
              <div class="fm-grid-item__overlay fm-grid-item__overlay--bottom-left">
                <div class="fm-grid-item__actions">
                  {isVideo.value ? (
                    <Tooltip title="系统打开"><button class="fm-grid-item__action-btn" onClick={(e) => { e.stopPropagation(); void props.onOpenWithSystem(file) }}><UiAntIcon name="PlayCircleOutlined"/></button></Tooltip>
                  ) : (
                    <Tooltip title="预览/打开"><button class="fm-grid-item__action-btn" onClick={(e) => { e.stopPropagation(); props.onPreviewFile(file) }}><UiAntIcon name="FolderOpenOutlined"/></button></Tooltip>
                  )}
                  <Tooltip title="打开目录"><button class="fm-grid-item__action-btn" onClick={(e) => { e.stopPropagation(); props.onOpenInExplorer(file) }}><UiAntIcon name="FolderOutlined"/></button></Tooltip>
                  <Tooltip title="删除"><button class="fm-grid-item__action-btn fm-grid-item__action-btn--danger" onClick={(e) => { e.stopPropagation(); props.onDeleteFile(file) }}><UiAntIcon name="DeleteOutlined"/></button></Tooltip>
                </div>
              </div>
              {isVideo.value && (
                <div class="fm-grid-item__overlay fm-grid-item__overlay--bottom-actions">
                  <div class="fm-grid-item__progress-wrap" onClick={(e) => e.stopPropagation()}>
                    <input 
                      class="fm-grid-item__progress" 
                      type="range" 
                      min={0} 
                      max={videoDuration.value || 100} 
                      step={0.1} 
                      value={videoCurrentTime.value} 
                      onInput={onProgressInput} 
                    />
                    <span class="fm-grid-item__progress-time">{formatDuration(videoCurrentTime.value)} / {formatDuration(videoDuration.value)}</span>
                  </div>
                  <div class="fm-grid-item__actions">
                    <Tooltip title={isVideoPlaying.value ? '暂停' : '播放'}>
                      <button class="fm-grid-item__action-btn" onClick={(e) => { e.stopPropagation(); toggleCardVideoPlayback() }}>
                        <UiAntIcon name={isVideoPlaying.value ? 'PauseOutlined' : 'CaretRightOutlined'} />
                      </button>
                    </Tooltip>
                    <Tooltip title="预览">
                      <button class="fm-grid-item__action-btn" onClick={(e) => { e.stopPropagation(); props.onPreviewFile(file) }}>
                        <UiAntIcon name="EyeOutlined" />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              )}
            </div>
          )
        }
      }
    })

    return () => {
      if (!props.files.length) {
        return <div class="fm-grid-empty"><UiAntIcon name="InboxOutlined" class="fm-grid-empty__icon"/><p>暂无文件</p></div>
      }
      return (
        <div class="fm-grid-container" style={{ '--fm-grid-columns': props.gridColumns } as any}>
          {props.files.map((file) => <FileGridItem key={file.id} file={file}/>) }
        </div>
      )
    }
  }
})
