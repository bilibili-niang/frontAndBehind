import { computed, ref } from 'vue'
import { listItems, type ShareItemCard } from '@/api/share'
import { tmdbImageUrl } from '@pkg/utils'

/** 首页随机作品条数（与主展示区网格一致） */
const HOT_SIZE = 8
/** 功能切换卡片拼贴最多取几张海报 */
const COLLAGE_SIZE = 4

/**
 * 落地页随机作品共享状态（模块级单例）：
 * 主展示区 HotResourcesSection 与底部功能切换卡片共用同一次请求与同一批海报，
 * 功能来回切换时既不重复发请求，也不会出现两处随机结果不一致。
 */
const list = ref<ShareItemCard[]>([])
const loading = ref(true)
let requested = false

/** 卡片背景拼贴用的海报 URL 列表（最多 4 张，过滤空海报） */
const posterPreviews = computed(() =>
  list.value
    .filter((work) => Boolean(work.posterPath))
    .slice(0, COLLAGE_SIZE)
    .map((work) => tmdbImageUrl(work.posterPath as string) ?? '')
    .filter(Boolean)
)

export const useLandingRandomWorks = () => {
  /** 幂等加载：首次调用发请求，后续切回直接复用缓存结果 */
  const ensureLandingRandomWorks = async () => {
    if (requested) return
    requested = true
    try {
      // 作品粒度 + 随机 + 只出已匹配作品；WorkCardItem 内部按 workId 跳新详情页
      const res = await listItems({ current: 1, size: HOT_SIZE, sort: 'random', matchedOnly: true })
      if (res?.isSuccess()) {
        list.value = res.getData()?.records ?? []
      }
    } finally {
      loading.value = false
    }
  }

  return { list, loading, posterPreviews, ensureLandingRandomWorks }
}
