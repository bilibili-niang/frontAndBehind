import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { markdownTableToCsv } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: 'Markdown 表格转 CSV',
  description: 'Markdown 表格一键转换为 CSV，含引号转义。',
  keywords: ['markdown', 'csv', '表格转换', 'md 表格'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Markdown 表格转 CSV（W2）：TransformPane 薄壳，内核见 utils/jsonTools.ts */
export default defineComponent({
  name: 'ToolsMarkdownTableToCsv',
  setup() {
    return () => (
      <ToolPageShell title="Markdown 表格转 CSV" description="粘贴 Markdown 表格，自动转换为 CSV。">
        <TransformPane
          placeholder={'在此粘贴 Markdown 表格…\n| 名称 | 波次 |\n| --- | --- |\n| 时间计算器 | 1 |'}
          transform={markdownTableToCsv}
          emptyHint="粘贴表格后自动转换"
        />
      </ToolPageShell>
    )
  }
})
