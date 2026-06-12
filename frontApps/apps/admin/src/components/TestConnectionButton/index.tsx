import { defineComponent, ref } from 'vue'
import { Button, message } from '@pkg/ui'
import request from '@/api/request'

export default defineComponent({
  name: 'TestConnectionButton',
  setup() {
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

    return () => (
      <div style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 99999,
        background: 'white',
        padding: '4px',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
      }}>
        <Button
          type="primary"
          loading={loading.value}
          onClick={testConnection}
        >
          测试后端连接
        </Button>
      </div>
    )
  }
})
