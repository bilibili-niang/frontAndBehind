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

/** 链接健康状态常量（与后端 LINK_STATUS 一致） */
const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const

export default defineComponent({
  name: 'ShareCard',
  props: {
    item: {
      type: Object as PropType<{
        id: string
        title: string
        platform: string
        viewCount: number
        /** 链接健康状态：0=未检测 / 1=有效 / 2=失效 / 3=检测异常 */
        linkStatus?: number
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
      const isInvalid = item.linkStatus === LINK_STATUS.INVALID
      const isError = item.linkStatus === LINK_STATUS.ERROR

      return (
        <div
          class={{
            'share-card': true,
            'share-card--invalid': isInvalid,
            'share-card--error': isError
          }}
          onClick={() => props.onClick?.(item.id)}
        >
          <div class="share-card__cover">
            <div class="share-card__cover-placeholder">暂无封面</div>
            <Tag class={`share-card__platform ${platformClass}`}>
              {platformLabel}
            </Tag>
            {isInvalid && (
              <span class="share-card__link-badge share-card__link-badge--invalid">已失效</span>
            )}
            {isError && (
              <span class="share-card__link-badge share-card__link-badge--error">检测异常</span>
            )}
          </div>
          <div class="share-card__body">
            <h3 class="share-card__title">{item.title}</h3>
            <div class="share-card__stats">
              <span>👁 {item.viewCount}</span>
            </div>
          </div>
        </div>
      )
    }
  }
})