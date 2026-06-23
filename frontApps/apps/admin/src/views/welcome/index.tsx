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
      title: '欢迎使用智能简历制作平台 | Resume Builder',
      description: '从今天开始，创建一份让 HR 眼前一亮的专业简历。',
      keywords: ['欢迎', '简历平台', '注册'],
      url: 'https://your-domain.com/welcome',
      type: 'website',
      siteName: '智能简历制作平台',
      locale: 'zh_CN'
    })

    onMounted(() => {
      // 触发预渲染就绪事件（prerender 插件会等待这个事件再捕获 HTML）
      document.dispatchEvent(new Event('render-event'))
    })

    const links = [
      {
        url: '/resume/home',
        title: '简历制作',
        description: '创建专业的个人简历',
        image: 'https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=professional%20resume%20creation%20dashboard&image_size=square',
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
  // 是否隐藏侧边菜单
  hideInMenu: false,
  icon: 'more2'
}
