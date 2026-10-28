import { defineComponent, onMounted, ref } from 'vue'
import { Button, Spin } from '@pkg/ui'
import { useRouter } from 'vue-router'
import type { RouteMeta } from '@/router/routeMeta'
import request from '@/api/request'
import { useAuthStore } from '@/store/auth'

export const routeMeta: RouteMeta = {
  title: 'GitHub 登录',
  hideInMenu: true,
  purePage: true,
  requiresAuth: false,
}

/**
 * GitHub OAuth 回调落地页（2026-10-28）：URL 带一次性 ticket（后端 redirect 传入），
 * 调 exchange 接口换取 token+userInfo → setAuth → 回首页。
 * 纯页面：仅处理 query 参数与登录态写入，不渲染业务 UI。
 */
export default defineComponent({
  name: 'GithubCallback',
  setup() {
    const router = useRouter()
    const auth = useAuthStore()
    const error = ref('')
    const done = ref(false)

    onMounted(async () => {
      const params = new URLSearchParams(window.location.search)
      const ticket = params.get('ticket')
      const err = params.get('error')
      if (err) {
        error.value = err === 'not_configured' ? 'GitHub 登录暂未开放' : 'GitHub 登录失败，请重试'
        return
      }
      if (!ticket) {
        error.value = '缺少登录凭证'
        return
      }
      try {
        const res: any = await request({
          url: '/api/auth/github/exchange',
          method: 'get',
          params: { ticket },
          noToken: true,
        })
        if (!res?.data?.token) throw new Error('exchange empty')
        auth.setAuth(res.data.token, res.data.userInfo)
        done.value = true
        setTimeout(() => router.replace('/'), 800)
      } catch {
        error.value = '登录凭证交换失败，请重试'
      }
    })

    return () => (
      <div class="tool-shell" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}>
        {error.value ? (
          <div style={{ textAlign: 'center' }}>
            <p style={{ color: 'var(--ice-color-danger, #d73a49)' }}>{error.value}</p>
            <Button size="small" onClick={() => router.replace('/')}>返回首页</Button>
          </div>
        ) : done.value ? (
          <p>登录成功，正在跳转…</p>
        ) : (
          <Spin />
        )}
      </div>
    )
  },
})
