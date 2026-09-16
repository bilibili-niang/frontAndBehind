import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { PPT_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'PPT 备忘录',
  description: 'PPT 快捷键、设计速成与放映导出技巧，点击复制。',
  keywords: ['ppt', '幻灯片', '快捷键', '演示'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** PPT 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsPptMemo',
  setup() {
    return () => (
      <ToolPageShell title="PPT 备忘录" description="快捷键、设计与放映技巧，点击条目复制。">
        <ContentMemoShell sections={PPT_MEMO} note="演示三件套先设置：幻灯片比例、母版、演讲者视图。" />
      </ToolPageShell>
    )
  }
})
