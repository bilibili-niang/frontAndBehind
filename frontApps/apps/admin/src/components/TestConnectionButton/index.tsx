import { defineComponent, ref } from 'vue'
import { Button, message } from '@pkg/ui'
import axios from 'axios'
import './style.scss'

/**
 * 全局悬浮的「测试后端连接」按钮
 * 放在 <App/> 顶层，与 RouterView 同级，确保任何路由下都能看到
 */
export default defineComponent({
  name: 'TestConnectionButton',
  setup() {
    const loading = ref(false)
    const onClick = async () => {
      loading.value = true
      try {
        const res: any = await axios.get('/api/test/connection', { timeout: 20000 })
        // eslint-disable-next-line no-console
        console.log('[TestConnectionButton] response:', res)
        const info = JSON.stringify(res?.data?.data || res?.data || 'OK').slice(0, 80)
        message.success(`连接成功: ${info}`)
      } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error('[TestConnectionButton] error:', err)
        message.error(`连接失败: ${err?.message || '网络超时'}`)
      } finally {
        loading.value = false
      }
    }
    return () => (
      <div class="test-connection-fab">
        <Button type="primary" loading={loading.value} onClick={onClick}>
          {loading.value ? '测试中...' : '测试后端连接'}
        </Button>
      </div>
    )
  }
})
