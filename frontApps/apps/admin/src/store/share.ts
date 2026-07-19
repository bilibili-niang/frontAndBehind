/**
 * Share Pinia Store - 分享全局状态
 *
 * Story: 2.1-2.5 + 3.1-3.4
 */

import { defineStore } from 'pinia'
import {
  listShares, getShareDetail, createShare, updateShare, removeShare, restoreShare,
  myPublish, myFavorite, toggleFavorite, toggleLike, listComments, createComment,
  deleteComment, reportShare, scrapeShare,
  listCategories, listTags,
  type ShareItem, type ScrapedData, type ShareCategory, type ShareTag, type ShareComment,
  type ListParams
} from '@/api/share'

interface ShareState {
  list: ShareItem[]
  total: number
  current: number
  size: number
  detail: ShareItem | null
  categories: ShareCategory[]
  tags: ShareTag[]
  myPublishList: ShareItem[]
  myFavoriteList: any[]
  loading: boolean
}

export const useShareStore = defineStore('share', {
  state: (): ShareState => ({
    list: [],
    total: 0,
    current: 1,
    size: 20,
    detail: null,
    categories: [],
    tags: [],
    myPublishList: [],
    myFavoriteList: [],
    loading: false
  }),

  actions: {
    async fetchList(params: ListParams = {}) {
      this.loading = true
      try {
        const res = await listShares({ current: this.current, size: this.size, ...params })
        if (res.success) {
          this.list = res.data.records
          this.total = res.data.total
          this.current = res.data.current
          this.size = res.data.size
        }
      } finally {
        this.loading = false
      }
    },

    async fetchDetail(id: string) {
      const res = await getShareDetail(id)
      if (res.success) this.detail = res.data
      return res.data
    },

    async fetchCategories() {
      if (this.categories.length > 0) return
      const res = await listCategories()
      if (res.success) this.categories = res.data
    },

    async fetchTags() {
      if (this.tags.length > 0) return
      const res = await listTags()
      if (res.success) this.tags = res.data
    },

    async submitCreate(data: Partial<ShareItem>) {
      return createShare(data)
    },

    async submitUpdate(id: string, data: Partial<ShareItem>) {
      return updateShare(id, data)
    },

    async submitRemove(id: string) {
      return removeShare(id)
    },

    async submitRestore(id: string) {
      return restoreShare(id)
    },

    async fetchMyPublish(params: ListParams = {}) {
      const res = await myPublish({ current: 1, size: 50, ...params })
      if (res.success) this.myPublishList = res.data.records
      return res.data
    },

    async fetchMyFavorite(params: ListParams = {}) {
      const res = await myFavorite({ current: 1, size: 50, ...params })
      if (res.success) this.myFavoriteList = res.data.records
      return res.data
    },

    async toggleFavorite(shareId: string) {
      return toggleFavorite(shareId)
    },

    async toggleLike(shareId: string) {
      return toggleLike(shareId)
    },

    async fetchComments(shareId: string, params: ListParams = {}) {
      return listComments(shareId, { current: 1, size: 50, ...params })
    },

    async submitComment(shareId: string, content: string, parentId?: string) {
      return createComment(shareId, content, parentId)
    },

    async submitDeleteComment(id: string) {
      return deleteComment(id)
    },

    async submitReport(shareId: string, reason: number, description?: string) {
      return reportShare(shareId, reason, description)
    },

    async submitScrape(title: string, year?: number): Promise<ScrapedData | null> {
      const res = await scrapeShare(title, year)
      return res.success ? res.data : null
    }
  }
})