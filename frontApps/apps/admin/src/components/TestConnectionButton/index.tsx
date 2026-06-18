import { defineComponent, ref } from 'vue'
import { Button, message } from '@pkg/ui'
import { reqResolve, reqToast } from '@pkg/core'
import axios from 'axios'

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
        console.log('[TestConnectionButton] response:', res)
        reqToast({
          showSuccess: true,
          successMsg: `连接成功: ${JSON.stringify(res?.data?.data || res?.data || 'OK').slice(0, 80)}`,
          errorMsg: '测试失败'
        })
      } catch (err: any) {
        console.error('[TestConnectionButton] error:', err)
        reqResolve({
          showSuccess: false,
          errorMsg: `连接失败: ${err?.message || '网络超时'}`
        })
      } finally {
        loading.value = false
      }
    }
    return () => (
      <div
        style={{
          position: 'fixed',
          right: '20px',
          bottom: '20px',
          zIndex: 99999,
          background: 'var(--ice-color-bg-300, #fff)',
          padding: '8px 12px',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
        }}
      >
        <Button type="primary" loading={loading.value} onClick={onClick}>
          {loading.value ? '测试中...' : '测试后端连接'}
        </Button>
      </div>
    )
  }
})
