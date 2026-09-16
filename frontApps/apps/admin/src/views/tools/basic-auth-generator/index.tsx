import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { buildBasicAuthHeader } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: '登录认证信息生成',
  description: '用户名与密码生成 Basic Authorization 请求头，一键复制。',
  keywords: ['basic auth', '认证', '请求头', 'authorization'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Basic Auth 生成器（W2），内核见 utils/jsonTools.ts */
export default defineComponent({
  name: 'ToolsBasicAuthGenerator',
  setup() {
    const username = ref('')
    const password = ref('')

    const header = computed(() => {
      if (!username.value && !password.value) return ''
      return buildBasicAuthHeader(username.value, password.value)
    })

    return () => (
      <ToolPageShell title="登录认证信息生成" description="输入用户名密码，生成 Basic Authorization 请求头。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">用户名</span>
              <Input
                value={username.value}
                placeholder="username"
                onChange={(e: { target: { value: string } }) => (username.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">密码</span>
              <Input
                value={password.value}
                placeholder="password"
                onChange={(e: { target: { value: string } }) => (password.value = e.target.value)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__result">
            <span class="tool-plain__label">Authorization 头</span>
            <div class="tool-plain__result-row">
              <Input type="textarea" value={header.value} readonly autoSize={{ minRows: 2, maxRows: 4 }} />
              <Button type="primary" disabled={!header.value} onClick={() => copyTextWithToast(header.value, '已复制请求头')}>
                复制请求头
              </Button>
            </div>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
