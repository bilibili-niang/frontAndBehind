import { defineStore } from 'pinia'
import { ref } from 'vue'
import { searchApi } from '@/api'

/**
 * 文件分类统计
 */
export interface FileCounts {
  all: number
  image: number
  video: number
  audio: number
  document: number
  code: number
  archive: number
  executable: number
  other: number
}

/**
 * Everything 索引状态
 */
export interface IndexStatus {
  isRunning: boolean
  isReady: boolean
  version: string
}

/**
 * 文件索引状态管理 Store
 *
 * 使用 Everything 实时索引，不再需要手动扫描。
 * 此 Store 现在只管理 Everything 状态和文件分类统计。
 */
export const useIndexingStore = defineStore('indexing', () => {
  // ==================== State ====================

  /**
   * Everything 索引状态
   */
  const indexStatus = ref<IndexStatus>({
    isRunning: false,
    isReady: false,
    version: ''
  })

  /**
   * 文件分类统计
   */
  const fileCounts = ref<FileCounts>({
    all: 0,
    image: 0,
    video: 0,
    audio: 0,
    document: 0,
    code: 0,
    archive: 0,
    executable: 0,
    other: 0
  })

  // ==================== Actions ====================

  /**
   * 获取 Everything 索引状态
   */
  async function refreshIndexStatus() {
    try {
      const status = await searchApi.getIndexStatus()
      indexStatus.value = status
    } catch (error) {
      console.error('[IndexingStore] Failed to get index status:', error)
    }
  }

  /**
   * 刷新文件分类统计
   */
  async function refreshFileCounts() {
    try {
      const counts = await searchApi.getFileCounts()
      fileCounts.value = {
        all: counts.all || 0,
        image: counts.image || 0,
        video: counts.video || 0,
        audio: counts.audio || 0,
        document: counts.document || 0,
        code: counts.code || 0,
        archive: counts.archive || 0,
        executable: counts.executable || 0,
        other: counts.other || 0
      }
    } catch (error) {
      console.error('[IndexingStore] Failed to refresh file counts:', error)
    }
  }

  /**
   * 初始化 Store
   * 获取 Everything 状态和文件统计
   */
  async function initialize() {
    await refreshIndexStatus()
    await refreshFileCounts()
  }

  return {
    // State
    indexStatus,
    fileCounts,
    // Actions
    refreshIndexStatus,
    refreshFileCounts,
    initialize
  }
})
