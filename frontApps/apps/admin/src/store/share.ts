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
        if (res?.isSuccess()) {
          const data = res.getData()
          this.list = data?.records || []
          this.total = data?.total || 0
          this.current = data?.current || 1
          this.size = data?.size || 20
        }
      } finally {
        this.loading = false
      }
    },

    async fetchDetail(id: string) {
      const res = await getShareDetail(id)
      if (res?.isSuccess()) {
        const data = res.getData()
        this.detail = data as any
        return data
      }
      return null
    },

    async fetchCategories() {
      if (this.categories.length > 0) return
      const res = await listCategories()
      if (res?.isSuccess()) {
        const data = res.getData()
        this.categories = data || []
      }
    },

    async fetchTags() {
      if (this.tags.length > 0) return
      const res = await listTags()
      if (res?.isSuccess()) {
        const data = res.getData()
        this.tags = data || []
      }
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
      if (res?.isSuccess()) {
        const data = res.getData()
        this.myPublishList = data?.records || []
        return data
      }
      return null
    },

    async fetchMyFavorite(params: ListParams = {}) {
      const res = await myFavorite({ current: 1, size: 50, ...params })
      if (res?.isSuccess()) {
        const data = res.getData()
        this.myFavoriteList = data?.records || []
        return data
      }
      return null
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
      if (res?.isSuccess()) {
        const data = res.getData()
        return data as any
      }
      return null
    }
  }
})