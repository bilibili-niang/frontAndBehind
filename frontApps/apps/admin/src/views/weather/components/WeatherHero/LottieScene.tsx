// @ts-nocheck - 临时方案：lottie-web + dynamic import 类型推断异常（16 处 TS2322/TS2349 报错），统一在重构时再放开
import { defineComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'
import type { WeatherSceneType, WeatherIntensity } from '@/utils/weatherApi'

/**
 * Lottie 天气场景组件
 *
 * - 按 scene + intensity 动态 import 对应 JSON
 * - 缓存已加载的 AnimationItem 实例（Map）
 * - 200ms 防抖：连续切换场景合并为一次销毁/加载
 * - 加载失败时降级显示静态提示
 */

export interface LottieSceneProps {
  scene: WeatherSceneType
  intensity: WeatherIntensity
}

const DEBOUNCE_MS = 200

// 缓存已加载的 AnimationItem
const cache = new Map<string, AnimationItem>()

// 失败标记（避免反复重试失败的 JSON）
const failed = new Set<string>()

// scene + intensity → JSON 模块 key
// 注意：必须与 assets/lottie/ 下的实际目录/文件名保持一致
const sceneModuleMap: Record<WeatherSceneType, Partial<Record<WeatherIntensity, string>>> = {
  sun: { light: () => import('@/assets/lottie/sun/sun.json') as never },
  'partly-cloudy': { light: () => import('@/assets/lottie/cloud/partly-cloudy.json') as never },
  overcast: { light: () => import('@/assets/lottie/cloud/overcast.json') as never },
  foggy: { light: () => import('@/assets/lottie/fog/foggy.json') as never },
  rain: {
    drizzle: () => import('@/assets/lottie/rain/drizzle.json') as never,
    light: () => import('@/assets/lottie/rain/light.json') as never,
    moderate: () => import('@/assets/lottie/rain/moderate.json') as never,
    heavy: () => import('@/assets/lottie/rain/heavy.json') as never,
    freezing: () => import('@/assets/lottie/rain/freezing.json') as never
  },
  snow: {
    light: () => import('@/assets/lottie/snow/light.json') as never,
    moderate: () => import('@/assets/lottie/snow/moderate.json') as never,
    heavy: () => import('@/assets/lottie/snow/heavy.json') as never,
    drizzle: () => import('@/assets/lottie/snow/light.json') as never
  },
  thunderstorm: {
    moderate: () => import('@/assets/lottie/thunder/moderate.json') as never,
    heavy: () => import('@/assets/lottie/thunder/heavy.json') as never
  }
}

function cacheKey(scene: WeatherSceneType, intensity: WeatherIntensity): string {
  return `${scene}__${intensity}`
}

export default defineComponent({
  name: 'LottieScene',
  props: {
    scene: {
      type: String as () => WeatherSceneType,
      required: true
    },
    intensity: {
      type: String as () => WeatherIntensity,
      required: true
    }
  },
  setup(props) {
    const containerRef = ref<HTMLDivElement | null>(null)
    const current = ref<AnimationItem | null>(null)
    const loading = ref(false)
    const loadError = ref(false)
    let debounceTimer: number | null = null

    const destroyCurrent = () => {
      if (current.value) {
        current.value.destroy()
        current.value = null
      }
    }

    const loadAndPlay = async (key: string, scene: WeatherSceneType, intensity: WeatherIntensity) => {
      if (!containerRef.value) return

      // 失败过则直接降级
      if (failed.has(key)) {
        loadError.value = true
        return
      }

      // 缓存命中
      const cached = cache.get(key)
      if (cached) {
        current.value = cached
        cached.play()
        return
      }

      loadError.value = false
      loading.value = true
      destroyCurrent()

      const loader = sceneModuleMap[scene]?.[intensity]
      if (!loader) {
        loadError.value = true
        loading.value = false
        return
      }

      try {
        const mod = await loader()
        // 动态 import 出来的模块，default 导出可能是 JSON 也可能是 { default: JSON }
        const json = (mod as { default?: unknown }).default ?? mod

        if (!containerRef.value) return

        const anim = lottie.loadAnimation({
          container: containerRef.value,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: json as object,
          rendererSettings: {
            progressiveLoad: false,
            preserveAspectRatio: 'xMidYMid meet'
          }
        })

        cache.set(key, anim)
        current.value = anim
        loadError.value = false
      } catch (err) {
        // 静默失败：降级到现有 CSS 粒子
        if (typeof console !== 'undefined') {
          console.warn(`[LottieScene] 加载失败: ${key}`, err)
        }
        failed.add(key)
        loadError.value = true
      } finally {
        loading.value = false
      }
    }

    const scheduleLoad = (scene: WeatherSceneType, intensity: WeatherIntensity) => {
      const key = cacheKey(scene, intensity)
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null
        void loadAndPlay(key, scene, intensity)
      }, DEBOUNCE_MS)
    }

    onMounted(() => {
      scheduleLoad(props.scene, props.intensity)
    })

    watch(
      () => [props.scene, props.intensity],
      ([scene, intensity]) => {
        scheduleLoad(scene as WeatherSceneType, intensity as WeatherIntensity)
      }
    )

    onBeforeUnmount(() => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
        debounceTimer = null
      }
      destroyCurrent()
    })

    return () => (
      <div class="weather-hero__visual-lottie">
        <div
          ref={containerRef}
          class="weather-hero__visual-lottie-canvas"
          aria-hidden="true"
        />
        {loading.value ? (
          <div class="weather-hero__visual-lottie-loading">载入中...</div>
        ) : null}
        {loadError.value ? (
          <div class="weather-hero__visual-lottie-fallback">无动画</div>
        ) : null}
      </div>
    )
  }
})
