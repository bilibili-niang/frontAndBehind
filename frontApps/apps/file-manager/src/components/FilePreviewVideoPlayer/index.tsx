import { defineComponent, ref, onMounted, onBeforeUnmount, watch, type PropType } from 'vue'
import './index.scss'

export interface FilePreviewVideoPlayerProps {
  src: string
  poster?: string
  autoplayOnHover?: boolean
  muted?: boolean
  loop?: boolean
  preload?: 'none' | 'metadata' | 'auto'
  controls?: boolean
  playDelayMs?: number
  stopOnLeave?: boolean
}

export default defineComponent({
  name: 'FilePreviewVideoPlayer',
  props: {
    src: { type: String, required: true },
    poster: { type: String, default: '' },
    autoplayOnHover: { type: Boolean, default: true },
    muted: { type: Boolean, default: true },
    loop: { type: Boolean, default: true },
    preload: { type: String as PropType<'none' | 'metadata' | 'auto'>, default: 'metadata' },
    controls: { type: Boolean, default: false },
    playDelayMs: { type: Number, default: 100 },
    stopOnLeave: { type: Boolean, default: true }
  },
  emits: ['ready', 'play', 'pause', 'error', 'loadedmetadata', 'timeupdate'],
  setup(props, { emit, expose }) {
    const containerRef = ref<HTMLElement | null>(null)
    const videoRef = ref<HTMLVideoElement | null>(null)
    type PlyrModule = typeof import('plyr')
    let plyrModule: PlyrModule | null = null
    const player = ref<InstanceType<PlyrModule['default']> | null>(null)
    const hasError = ref(false)
    const isPlaying = ref(false)
    const hasReadyFrame = ref(false)
    const hasTriedPlay = ref(false)
    const isPlayerLoading = ref(true)
    let playTimeout: ReturnType<typeof setTimeout> | null = null

    function clearPlayTimeout() {
      if (playTimeout !== null) {
        clearTimeout(playTimeout)
        playTimeout = null
      }
    }

    async function initPlayer() {
      if (!videoRef.value) return

      try {
        if (!plyrModule) {
          const [plyr] = await Promise.all([
            import('plyr'),
            import('plyr/dist/plyr.css')
          ])
          plyrModule = plyr
        }

        if (!plyrModule) return

        const nativeVideo = videoRef.value

        const onLoadedData = () => {
          hasReadyFrame.value = true
          hasError.value = false
          emit('loadedmetadata', nativeVideo)
        }

        const onCanPlay = () => {
          hasReadyFrame.value = true
          hasError.value = false
          emit('loadedmetadata', nativeVideo)
        }

        const onTimeUpdate = () => {
          emit('timeupdate', nativeVideo)
        }

        const onNativeError = () => {
          // 只有在真正尝试播放后，且仍无法解码时才提示错误
          if (hasTriedPlay.value) {
            hasError.value = true
          }
        }

        nativeVideo.addEventListener('loadeddata', onLoadedData)
        nativeVideo.addEventListener('canplay', onCanPlay)
        nativeVideo.addEventListener('timeupdate', onTimeUpdate)
        nativeVideo.addEventListener('error', onNativeError)

        player.value = new plyrModule.default(videoRef.value, {
          controls: props.controls ? ['play-large', 'play', 'progress', 'current-time', 'mute', 'volume', 'settings', 'pip', 'fullscreen'] : [],
          muted: props.muted,
          loop: props.loop as any,
          autoplay: false,
          loadSprite: false,
          clickToPlay: props.controls,
          keyboard: { focused: true, global: false },
          invertTime: false,
          tooltips: { controls: false, seek: false }
        })

        player.value.on('ready', () => {
          emit('ready')
        })

        player.value.on('play', () => {
          isPlaying.value = true
          emit('play')
        })

        player.value.on('pause', () => {
          isPlaying.value = false
          emit('pause')
        })

        ;(player.value as any).__cleanupNativeListeners = () => {
          nativeVideo.removeEventListener('loadeddata', onLoadedData)
          nativeVideo.removeEventListener('canplay', onCanPlay)
          nativeVideo.removeEventListener('timeupdate', onTimeUpdate)
          nativeVideo.removeEventListener('error', onNativeError)
        }
        isPlayerLoading.value = false
      } catch {
        hasError.value = true
        isPlayerLoading.value = false
        emit('error')
      }
    }

    function play() {
      if (hasError.value || !player.value) return
      try {
        hasTriedPlay.value = true
        const p = player.value
        if (p.paused) {
          const result = p.play()
          if (result && typeof result.catch === 'function') {
            result.catch(() => {
              // 仅在已尝试且仍不可播时给出错误态
              hasError.value = true
              emit('error')
            })
          }
        }
      } catch {}
    }

    function pause() {
      if (!player.value) return
      try {
        player.value.pause()
      } catch {}
    }

    function stopAndReset() {
      if (!player.value) return
      try {
        player.value.pause()
        player.value.currentTime = 0
      } catch {}
    }

    function handleMouseEnter() {
      if (!props.autoplayOnHover) return
      clearPlayTimeout()
      playTimeout = setTimeout(() => {
        play()
      }, props.playDelayMs)
    }

    function handleMouseLeave() {
      clearPlayTimeout()
      if (!props.stopOnLeave) return
      pause()
    }

    function handleFocus() {
      handleMouseEnter()
    }

    function handleBlur() {
      handleMouseLeave()
    }

    watch(() => props.src, () => {
      hasError.value = false
      isPlaying.value = false
      hasReadyFrame.value = false
      hasTriedPlay.value = false
      if (player.value) {
        player.value.source = {
          type: 'video',
          sources: [{ src: props.src }]
        }
      }
    })

    onMounted(() => {
      initPlayer().catch(() => {
        hasError.value = true
        isPlayerLoading.value = false
        emit('error')
      })
    })

    onBeforeUnmount(() => {
      clearPlayTimeout()
      if (player.value) {
        ;(player.value as any).__cleanupNativeListeners?.()
        player.value.destroy()
        player.value = null
      }
    })

    expose({
      play,
      pause,
      stopAndReset,
      getPlayer: () => player.value
    })

    return () => (
      <div
        ref={containerRef}
        class={['file-preview-video-player', { 'file-preview-video-player--error': hasError.value }]}
        onMouseenter={handleMouseEnter}
        onMouseleave={handleMouseLeave}
        onFocusin={handleFocus}
        onFocusout={handleBlur}
      >
        {isPlayerLoading.value ? <div class="file-preview-video-player__loading">播放器加载中...</div> : null}
        {hasError.value ? (
          <div class="file-preview-video-player__error">
            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>内置播放器不支持该视频编码</span>
          </div>
        ) : (
          <video
            ref={videoRef}
            class="file-preview-video-player__video"
            src={props.src}
            poster={props.poster}
            muted={props.muted}
            playsinline
            preload={props.preload}
          />
        )}
      </div>
    )
  }
})
