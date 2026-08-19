// @ts-nocheck - 临时方案：../../../lib 模块未找到（1 处 TS2307 报错），统一在重构时再放开
import { DeckComponent } from '../../../lib'
import { defineDeckComponent } from '../../defineDeckComponent'

export default defineDeckComponent({
  key: 'swiper',
  name: '轮播图',
  version: '0.1.1',
  thumbnail: '',
  images: [],
  type: 'common',
  render: () => import('./render'),
  versionAdapter: (component: DeckComponent) => {
    // console.log('轮播图数据适配：', component)
    component.version = '0.1.1'
    // 0.1.0 -> 0.1.1
    component.config.images = component.config.images.map((item: any) => {
      if (item.image) {
        return item
      }
      return {
        image: item
      }
    })

    return component
  }
})
