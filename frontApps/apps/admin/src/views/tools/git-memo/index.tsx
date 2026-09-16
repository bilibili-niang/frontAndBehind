import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { GIT_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'Git 备忘录',
  description: 'Git 常用命令速查：基础操作、分支、远程协作、撤销回退与技巧，点击复制。',
  keywords: ['git', '命令', '速查', '备忘录'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Git 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsGitMemo',
  setup() {
    return () => (
      <ToolPageShell title="Git 备忘录" description="常用命令速查，点击条目一键复制。">
        <ContentMemoShell sections={GIT_MEMO} note="点击任意命令条目即可复制；--force-with-lease 优先于 --force。" />
      </ToolPageShell>
    )
  }
})
