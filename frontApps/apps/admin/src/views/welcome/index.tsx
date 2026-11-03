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
      title: '攒点工具 | 欢迎',
      description: '欢迎来到攒点工具——慢慢攒起来的实用工具集合。',
      keywords: ['攒点工具', '工具集合', '欢迎', '资源分享', '网盘'],
      url: '/welcome',
      type: 'website',
      siteName: '攒点工具',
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
        image: `${import.meta.env.BASE_URL}images/welcome/resume.png`,
        useRouter: true,
        target: '_blank'
      },
      {
        url: '/share/home',
        title: '资源分享',
        description: '发现并分享全网优质网盘资源',
        image: `${import.meta.env.BASE_URL}images/welcome/share.png`,
        useRouter: true,
        target: '_blank'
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
  // 是否隐藏侧边菜单（2026-11-03：旧平台入口页不再对用户暴露，仅保留直达路径）
  hideInMenu: true,
  icon: 'more2'
}
