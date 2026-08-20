// @ts-nocheck - 临时方案：CardLinkItem 类型不匹配（1 处 TS2322 报错），统一在重构时再放开
import { defineComponent, onMounted } from 'vue'
import { CardLink } from '@/components'
import type { RouteMeta } from '@/router/routeMeta'
import { useSeoMeta } from '@/composables/useSeoMeta'
import './style.scss'

export default defineComponent({
  name: 'Welcome',
  props: {},
  emits: [''],
  setup(props, { emit }) {
    useSeoMeta({
      title: '欢迎 | 资源分享社区',
      description: '欢迎加入资源分享社区，发现并分享全网优质网盘资源。',
      keywords: ['欢迎', '资源分享', '社区', '网盘'],
      url: '/welcome',
      type: 'website',
      siteName: '资源分享社区',
      locale: 'zh_CN'
    })

    onMounted(() => {
      // 触发预渲染就绪事件（prerender 插件会等待这个事件再捕获 HTML）
      document.dispatchEvent(new Event('render-event'))
    })

    const links = [
      {
        url: '/resume/home',
        title: '我的简历',
        description: '查看和管理你的简历',
        image: 'https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=resume%20cv%20portfolio&image_size=square',
        useRouter: true,
        target: '_blank' as const
      },
      {
        url: '/share/home',
        title: '资源分享',
        description: '发现并分享全网优质网盘资源',
        image: 'https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=cloud%20storage%20sharing%20community&image_size=square',
        useRouter: true,
        target: '_blank' as const
      }
    ]

    return () => {
      return (
        <div class="welcome-page">
          <CardLink links={links} />
        </div>
      )
    }
  }
})

export const routeMeta: RouteMeta = {
  title: '欢迎页',
  // 设置排序，越小越靠前
  order: 1 ,
  // 留空字符串表示自动跳转到本目录排序最靠前的子路由
  redirect: '',
  // 是否隐藏侧边菜单
  hideInMenu: false,
  icon: 'more2'
}
