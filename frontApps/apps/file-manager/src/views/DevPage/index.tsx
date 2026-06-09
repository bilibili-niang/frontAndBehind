import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import { ExperimentOutlined } from '@ant-design/icons-vue'
import { Button } from '@pkg/ui'
import './index.scss'

/**
 * 开发环境专属页面
 *
 * 该页面仅在开发环境可见，刷新后不会触发 tab 回显跳转。
 */

export default defineComponent({
  name: 'DevPage',
  setup() {
    const router = useRouter()

    /**
     * 跳转到 Figma 设计测试页面
     */
    const goToFigmaTest = (): void => {
      router.push('/figma-test')
    }

    /**
     * 跳转到还原度分级演示页面
     */
    const goToRestorationLevel = (): void => {
      router.push('/dev/restoration-level')
    }

    return () => (
      <div class="dev-page">
        <div class="action-shell">
          <div class="section-title">功能测试</div>
          <div class="action-buttons">
            <Button
              type="primary"
              size="large"
              onClick={goToFigmaTest}
              v-slots={{
                icon: () => <ExperimentOutlined />
              }}
            >
              Figma 设计测试页面
            </Button>
            <Button
              size="large"
              onClick={goToRestorationLevel}
              v-slots={{
                icon: () => <ExperimentOutlined />
              }}
            >
              页面还原度分级演示
            </Button>
          </div>
        </div>
      </div>
    )
  }
})
