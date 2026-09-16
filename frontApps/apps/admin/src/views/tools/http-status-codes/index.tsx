import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { HTTP_STATUS_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: '网页状态码查询',
  description: 'HTTP 状态码速查：2xx/3xx/4xx/5xx 含义与高频场景。',
  keywords: ['http', '状态码', '404', '502', '速查'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** HTTP 状态码速查（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsHttpStatusCodes',
  setup() {
    return () => (
      <ToolPageShell title="网页状态码查询" description="HTTP 状态码分组速查。">
        <ContentMemoShell sections={HTTP_STATUS_MEMO} note="401 是「没登录」，403 是「登录了但没权限」——别混用。" />
      </ToolPageShell>
    )
  }
})
