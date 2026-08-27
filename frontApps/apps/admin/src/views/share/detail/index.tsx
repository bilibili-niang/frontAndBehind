/**
 * Share Detail - 分享详情页（图文详情 + 网盘链接）
 *
 * Story: 2.3-detail-page
 */

import { computed, defineComponent, onMounted, ref } from 'vue'
import { Button, message, Input, Spin, Empty, Tag } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import LandingHeader from '@/components/landing/LandingHeader'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

/** 链接健康状态常量（与后端 LINK_STATUS 一致） */
const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const

const LINK_STATUS_LABEL: Record<number, { label: string; color: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '未检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '链接有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '链接已失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '检测异常', color: 'orange' }
}

export const routeMeta: RouteMeta = {
  title: '分享详情',
  hideInMenu: true,
  requiresAuth: false,
  purePage: true
}

export default defineComponent({
  name: 'ShareDetail',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const shareId = computed(() => route.params.id as string)

    const loading = ref(true)
    const notFound = ref(false)
    const detail = computed(() => store.detail)

    const loadDetail = async () => {
      loading.value = true
      notFound.value = false
      try {
        await store.fetchDetail(shareId.value)
        notFound.value = !store.detail
      } catch {
        notFound.value = true
      } finally {
        loading.value = false
      }
    }

    onMounted(() => loadDetail())

    const handleCopyUrl = async () => {
      if (!detail.value) return
      try {
        await navigator.clipboard.writeText(detail.value.url)
        message.success('已复制到剪贴板')
      } catch {
        message.error('复制失败，请手动复制')
      }
    }

    return () => {
      if (loading.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <div class="share-detail__loading"><Spin tip="加载中..." /></div>
          </div>
        )
      }
      if (notFound.value || !detail.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <Empty
              description="分享不存在或已下架"
              class="share-detail__loading"
            >
              <Button type="primary" onClick={() => router.push('/share/home')}>
                返回资源广场
              </Button>
            </Empty>
          </div>
        )
      }
      const s = detail.value

      return (
        <div class="share-detail share-detail--pure">
          <LandingHeader />
          <div class="share-detail__hero">
            <Button onClick={() => router.back()} class="share-detail__back">返回资源广场</Button>
          </div>

          <div class="share-detail__main">
            <div class="share-detail__info">
              <h1>{s.title}</h1>
              {s.linkStatus !== undefined && s.linkStatus !== LINK_STATUS.UNCHECKED && (
                <div class="share-detail__link-status">
                  <Tag color={LINK_STATUS_LABEL[s.linkStatus]?.color || 'default'}>
                    {LINK_STATUS_LABEL[s.linkStatus]?.label || '未知状态'}
                  </Tag>
                  {s.linkCheckedAt && (
                    <span class="share-detail__link-checked">
                      检测于 {new Date(s.linkCheckedAt).toLocaleString('zh-CN')}
                    </span>
                  )}
                </div>
              )}

              <div class="share-detail__panel">
                <div class="share-detail__url-row">
                  <Input value={s.url} readonly />
                  <Button type="primary" onClick={handleCopyUrl}>复制链接</Button>
                </div>
                {s.extractCode && (
                  <div class="share-detail__extract">
                    <strong>提取码：</strong>
                    <code>{s.extractCode}</code>
                    <Button size="small" onClick={async () => {
                      await navigator.clipboard.writeText(s.extractCode || '')
                      message.success('已复制提取码')
                    }}>复制</Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )
    }
  }
})
