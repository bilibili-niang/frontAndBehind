import { defineComponent, ref } from 'vue' 
import { CardLink } from '@/components'
import type { RouteMeta } from '@/router/routeMeta'
import { Button, message } from '@pkg/ui'
import request from '@/api/request'
import './style.scss'

export default defineComponent({
  name: 'Welcome',
  props: {},
  emits: [''],
  setup(props, { emit }) {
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

    const loading = ref(false)

    const testConnection = async () => {
      loading.value = true
      try {
        const res = await request.post('/test/connection', {
          test: '这是一个测试请求',
          timestamp: Date.now()
        }, {
          ignoreLogin: true,
          noToken: true
        })
        message.success('请求成功！后端已收到请求')
        console.log('后端返回结果:', res)
      } catch (e: any) {
        message.error('请求失败: ' + (e.message || '未知错误'))
        console.error('请求错误:', e)
      } finally {
        loading.value = false
      }
    }

    return () => {
      return (
        <div class="welcome-page">
          <CardLink links={links} />
          <div class="fixed bottom-6 right-6">
            <Button
              type="primary"
              loading={loading.value}
              onClick={testConnection}
            >
              测试后端连接
            </Button>
          </div>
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
