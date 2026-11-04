import { defineComponent, ref, computed, watch, onMounted } from 'vue'
import { Vue3Lottie } from 'vue3-lottie'
import './index.scss'

interface LottieAnimationProps {
  /** Lottie JSON 数据或 URL */
  animationData?: object
  animationLink?: string
  /** 动画宽度 */
  width?: number | string
  /** 动画高度 */
  height?: number | string
  /** 是否自动播放 */
  autoplay?: boolean
  /** 是否循环播放 */
  loop?: boolean
  /** 播放速度 (1为正常) */
  speed?: number
  /** 初始播放帧 (0-100) */
  playOnHover?: boolean
  /** 动画方向：1=正向，-1=反向（Vue3Lottie 契约是 'forward' | 'reverse'，number 直传不被识别恒正向，透传处按语义映射） */
  direction?: 1 | -1
  /** 播放模式：normal / bounce */
  mode?: 'normal' | 'bounce'
}

export default defineComponent({
  name: 'LottieAnimation',
  props: {
    animationData: {
      type: Object,
      default: undefined
    },
    animationLink: {
      type: String,
      default: undefined
    },
    width: {
      type: [Number, String],
      default: 200
    },
    height: {
      type: [Number, String],
      default: 200
    },
    autoplay: {
      type: Boolean,
      default: true
    },
    loop: {
      type: Boolean,
      default: true
    },
    speed: {
      type: Number,
      default: 1
    },
    playOnHover: {
      type: Boolean,
      default: false
    },
    direction: {
      type: Number,
      default: 1
    },
    mode: {
      type: String,
      default: 'normal'
    }
  },
  emits: ['onAnimationLoaded', 'onAnimationError'],
  setup(props, { emit, expose }) {
    const lottieRef = ref<InstanceType<typeof Vue3Lottie> | null>(null)
    const isLoaded = ref(false)

    const animationOptions = computed(() => {
      const options: Record<string, unknown> = {
        width: props.width,
        height: props.height,
        autoplay: props.autoplay,
        loop: props.loop,
        speed: props.speed,
        playOnHover: props.playOnHover,
        direction: props.direction,
        mode: props.mode
      }

      if (props.animationData) {
        options.animationData = props.animationData
      }
      if (props.animationLink) {
        options.animationLink = props.animationLink
      }

      return options
    })

    const handleAnimationLoaded = () => {
      isLoaded.value = true
      emit('onAnimationLoaded')
    }

    const handleAnimationError = (error: unknown) => {
      console.error('[LottieAnimation] 加载失败:', error)
      emit('onAnimationError', error)
    }

    // 暴露控制方法
    const play = () => lottieRef.value?.play()
    const pause = () => lottieRef.value?.pause()
    const stop = () => lottieRef.value?.stop()
    const setSpeed = (speed: number) => lottieRef.value?.setSpeed(speed)
    // Vue3Lottie 的方向契约是 'forward' | 'reverse'（内部再映射 lottie-web 的 1/-1），语义等价转换
    const setDirection = (direction: 1 | -1) =>
      lottieRef.value?.setDirection(direction === 1 ? 'forward' : 'reverse')

    expose({
      play,
      pause,
      stop,
      setSpeed,
      setDirection,
      isLoaded
    })

    return () => (
      <div
        class="lottie-animation"
        // 动态尺寸走 CSS 变量注入（--anim-w/--anim-h），规则本体在 index.scss——禁止行内 width/height
        style={{
          '--anim-w': typeof props.width === 'number' ? `${props.width}px` : props.width,
          '--anim-h': typeof props.height === 'number' ? `${props.height}px` : props.height
        }}
      >
        {props.animationData || props.animationLink ? (
          <Vue3Lottie
            ref={lottieRef}
            animationLink={props.animationLink}
            animationData={props.animationData}
            height={props.height}
            width={props.width}
            autoplay={props.autoplay}
            loop={props.loop}
            speed={props.speed}
            playOnHover={props.playOnHover}
            direction={props.direction === -1 ? 'reverse' : 'forward'}
            mode={props.mode}
            onAnimationLoaded={handleAnimationLoaded}
            onError={handleAnimationError}
          />
        ) : (
          <div class="lottie-animation__placeholder">
            <span>未配置动画数据</span>
          </div>
        )}
      </div>
    )
  }
})
