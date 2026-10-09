<!--
  Share 公开详情页（无需登录）
  Story: ENG-203
  来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.7
-->
<template>
  <div class="share-public">
    <div v-if="loading" class="share-public__state">
      <span class="share-public__loading" />
      <p>正在加载…</p>
    </div>

    <div v-else-if="errorMsg" class="share-public__state share-public__state--error">
      <p>{{ errorMsg }}</p>
      <button class="share-public__btn" @click="goHome">回到首页</button>
    </div>

    <article v-else class="share-public__card">
      <header class="share-public__head">
        <span class="share-public__platform">{{ platformLabel }}</span>
        <h1 class="share-public__title">{{ data.title }}</h1>
        <div v-if="data.linkStatus !== undefined && data.linkStatus !== LINK_STATUS.UNCHECKED" class="share-public__link-status">
          <span
            class="share-public__link-badge"
            :class="`share-public__link-badge--${LINK_STATUS_LABEL[data.linkStatus]?.color || 'default'}`"
          >
            {{ LINK_STATUS_LABEL[data.linkStatus]?.label || '未知状态' }}
          </span>
          <span v-if="data.linkCheckedAt" class="share-public__link-checked">
            检测于 {{ formatTime(data.linkCheckedAt) }}
          </span>
        </div>
      </header>

      <dl class="share-public__meta">
        <div v-if="data.extractCode">
          <dt>提取码</dt>
          <dd>
            <code>{{ data.extractCode }}</code>
            <button class="share-public__btn-mini" @click="copy(data.extractCode || '', '提取码')">
              复制
            </button>
          </dd>
        </div>
        <div>
          <dt>浏览</dt>
          <dd>{{ data.viewCount }}</dd>
        </div>
        <div>
          <dt>发布于</dt>
          <dd>{{ formatTime(data.createdAt) }}</dd>
        </div>
      </dl>

      <a class="share-public__open" :href="data.url" target="_blank" rel="noopener">
        打开网盘链接
      </a>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { LINK_STATUS, PLATFORM_LABELS } from '@pkg/config'
import { message } from '@pkg/ui'

interface SharePublicData {
  id: string
  title: string
  url: string
  extractCode: string | null
  platform: string
  viewCount: number
  createdAt: string
  /** 链接健康状态：0=未检测 / 1=有效 / 2=失效 / 3=检测异常 */
  linkStatus: number
  /** 最后一次复检时间 */
  linkCheckedAt: string | null
}

// LINK_STATUS 常量由 @/constants/share 提供（前端 B6 去重） as const

const LINK_STATUS_LABEL: Record<number, { label: string; color: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '未检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '链接有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '链接已失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '检测异常', color: 'orange' }
}

const route = useRoute()
const router = useRouter()
const data = ref<SharePublicData>({} as SharePublicData)
const platformLabel = computed(() => PLATFORM_LABELS[data.value?.platform] || data.value?.platform || '')
const loading = ref(true)
const errorMsg = ref('')

async function load() {
  const urlHash = String(route.params.urlHash || '')
  if (!/^[a-f0-9]{64}$/.test(urlHash)) {
    errorMsg.value = '链接格式不正确'
    loading.value = false
    return
  }
  try {
    const resp = await request.get<{ data: SharePublicData }>(`/share/public/by-hash/${urlHash}`)
    if (!resp?.data) {
      errorMsg.value = '分享不存在或已下架'
    } else {
      data.value = resp.data
    }
  } catch (e: unknown) {
    const err = e as { msg?: string; message?: string }
    errorMsg.value = err.msg || err.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function formatTime(t: string): string {
  if (!t) return ''
  const d = new Date(t)
  if (Number.isNaN(d.getTime())) return t
  return d.toLocaleString('zh-CN')
}

async function copy(text: string, label: string) {
  // 复制必须有反馈（2026-10-09 移动端审查：触屏用户此前成功失败都无感知）
  try {
    await navigator.clipboard.writeText(text)
    message.success(`${label}已复制`)
  } catch {
    message.error(`${label}复制失败，请手动复制`)
  }
}

function goHome() {
  router.push('/landing')
}

onMounted(load)
</script>

<style scoped lang="scss">
@import './index.scss';
</style>