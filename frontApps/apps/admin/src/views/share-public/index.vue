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
        <span class="share-public__platform">{{ data.platform }}</span>
        <h1 class="share-public__title">{{ data.title }}</h1>
      </header>

      <p v-if="data.description" class="share-public__desc">{{ data.description }}</p>

      <div v-if="data.coverImage" class="share-public__cover">
        <img :src="data.coverImage" :alt="data.title" />
      </div>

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
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'

interface SharePublicData {
  id: string
  title: string
  description: string | null
  url: string
  extractCode: string | null
  coverImage: string | null
  platform: string
  viewCount: number
  createdAt: string
}

const route = useRoute()
const router = useRouter()
const data = ref<SharePublicData>({} as SharePublicData)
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
  try {
    await navigator.clipboard.writeText(text)
    // eslint-disable-next-line no-console
    console.log(`[share-public] ${label} 已复制`)
  } catch {
    /* 忽略剪贴板 API 不可用 */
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