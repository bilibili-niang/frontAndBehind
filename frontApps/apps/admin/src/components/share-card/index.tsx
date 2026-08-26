/**
 * ShareCard 组件 - 分享海报卡片（跨视图复用）
 *
 * Story: 2.x（瀑布流卡片）
 * 风格：CSS 变量 + 毛玻璃 + hover 浮起 + 平台徽章
 */

import { defineComponent, PropType } from 'vue'
import { Tag } from '@pkg/ui'
import './index.scss'

const PLATFORM_CLASSES: Record<string, string> = {
  ALIYUN: 'share-card__platform--aliyun',
  QUARK: 'share-card__platform--quark',
  BAIDU: 'share-card__platform--baidu',
  XUNLEI: 'share-card__platform--xunlei',
  PAN_115: 'share-card__platform--pan115',
  LANZOU: 'share-card__platform--lanzou',
  PAN_123: 'share-card__platform--pan123',
  ONEDRIVE: 'share-card__platform--onedrive',
  GOOGLE: 'share-card__platform--google',
  OTHER: 'share-card__platform--other'
}

const PLATFORM_LABELS: Record<string, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克',
  BAIDU: '百度网盘',
  XUNLEI: '迅雷',
  PAN_115: '115',
  LANZOU: '蓝奏云',
  PAN_123: '123 盘',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'GDrive',
  OTHER: '其他'
}

export default defineComponent({
  name: 'ShareCard',
  props: {
    item: {
      type: Object as PropType<{
        id: string
        title: string
        platform: string
        coverImage: string | null
        description: string | null
        likeCount: number
        favoriteCount: number
        commentCount: number
        scrapedData?: { poster?: string; score?: number } | null
      }>,
      required: true
    },
    onClick: { type: Function as PropType<(id: string) => void>, default: null }
  },
  setup(props) {
    return () => {
      const item = props.item
      const platformClass = PLATFORM_CLASSES[item.platform] || 'share-card__platform--other'
      const platformLabel = PLATFORM_LABELS[item.platform] || item.platform
      const poster = item.coverImage || item.scrapedData?.poster || null

      return (
        <div class="share-card" onClick={() => props.onClick?.(item.id)}>
          <div class="share-card__cover">
            {poster
              ? <img src={poster} alt={item.title} loading="lazy" />
              : <div class="share-card__cover-placeholder">暂无封面</div>}
            <Tag class={`share-card__platform ${platformClass}`}>
              {platformLabel}
            </Tag>
          </div>
          <div class="share-card__body">
            <h3 class="share-card__title">{item.title}</h3>
            {item.description && <p class="share-card__desc">{item.description.slice(0, 60)}</p>}
            <div class="share-card__stats">
              <span>👁 {item.likeCount + item.favoriteCount}</span>
              <span>💬 {item.commentCount}</span>
              {item.scrapedData?.score && <span>⭐ {item.scrapedData.score.toFixed(1)}</span>}
            </div>
          </div>
        </div>
      )
    }
  }
})