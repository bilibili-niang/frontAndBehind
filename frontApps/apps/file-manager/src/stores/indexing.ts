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
 * 文件统计 Store
 *
 * 2026-08 重构后仅保留文件分类统计能力。
 * 索引进度、索引启停相关状态由后端文件元数据同步流程承载，前端不再维护。
 */
export const useIndexingStore = defineStore('indexing', () => {
  // ==================== State ====================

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
   * 刷新文件分类统计
   */
  async function refreshFileCounts(): Promise<void> {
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

  return {
    // State
    fileCounts,
    // Actions
    refreshFileCounts
  }
})
