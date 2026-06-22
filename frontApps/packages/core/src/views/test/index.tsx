import { defineComponent } from 'vue'
import { Button, Icon } from '@pkg/ui'
import { useRouter } from 'vue-router'
import './style.scss'

export default defineComponent({
  name: 'TestCenterPage',
  setup() {
    const router = useRouter()

    const links = [
      {
        url: '/test/resume',
        title: '简历测试页',
        description: '简历相关功能测试入口',
      },
      {
        url: '/test/api',
        title: 'API 测试页',
        description: '接口调用与数据交互测试',
      },
      {
        url: '/test/components',
        title: '组件测试页',
        description: 'UI 组件功能测试',
      },
      {
        url: '/test/hooks',
        title: 'Hooks 测试页',
        description: '自定义 Hooks 功能测试',
      },
    ]

    const handleClick = (url: string) => {
      router.push(url)
    }

    return () => (
      <div class="test-page">
        <div class="test-page__cards">
          {links.map((link) => (
            <div
              key={link.url}
              class="test-page__card cursor-pointer"
              onClick={() => handleClick(link.url)}
            >
              <div class="test-page__card-icon">
                <Icon name="test" />
              </div>
              <div class="test-page__card-content">
                <h3 class="test-page__card-title">{link.title}</h3>
                <p class="test-page__card-desc">{link.description}</p>
              </div>
              <div class="test-page__card-arrow">
                <Icon name="right" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }
})
