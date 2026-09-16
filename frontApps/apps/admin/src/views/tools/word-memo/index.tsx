import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { WORD_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'Word 备忘录',
  description: 'Word 快捷键、排版技巧与效率功能速查，点击复制。',
  keywords: ['word', '排版', '快捷键', '技巧'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Word 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsWordMemo',
  setup() {
    return () => (
      <ToolPageShell title="Word 备忘录" description="快捷键、排版与效率技巧，点击条目复制。">
        <ContentMemoShell sections={WORD_MEMO} note="长文档第一原则：用「样式」组织标题，目录/导航/页码才自动化。" />
      </ToolPageShell>
    )
  }
})
