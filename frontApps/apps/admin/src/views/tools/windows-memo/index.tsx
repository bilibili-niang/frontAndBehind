import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { WINDOWS_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'Windows 备忘录',
  description: 'Windows 速查：Win+R 运行命令、终端命令与高频快捷键，点击复制。',
  keywords: ['windows', '快捷键', '命令', 'win+r'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Windows 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsWindowsMemo',
  setup() {
    return () => (
      <ToolPageShell title="Windows 备忘录" description="运行命令、终端命令与快捷键速查，点击复制。">
        <ContentMemoShell sections={WINDOWS_MEMO} note="点击条目复制；msconfig / regedit 等系统级入口请谨慎操作。" />
      </ToolPageShell>
    )
  }
})
