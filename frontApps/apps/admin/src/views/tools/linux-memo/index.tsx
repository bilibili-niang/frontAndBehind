import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { LINUX_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'Linux 备忘录',
  description: 'Linux 常用命令速查：文件、文本处理、系统进程、网络与权限，点击复制。',
  keywords: ['linux', '命令', '速查', 'shell'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Linux 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsLinuxMemo',
  setup() {
    return () => (
      <ToolPageShell title="Linux 备忘录" description="运维高频命令速查，点击条目一键复制。">
        <ContentMemoShell sections={LINUX_MEMO} note="点击任意命令复制；rm -rf 与 sed -i 前先确认路径与备份。" />
      </ToolPageShell>
    )
  }
})
