import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { EXCEL_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: 'Excel 备忘录',
  description: 'Excel 高频函数、快捷键与实用技巧速查，点击复制公式。',
  keywords: ['excel', '函数', 'vlookup', '快捷键', '公式'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Excel 备忘录（W3 E 类）：结构化数据见 ./data.ts */
export default defineComponent({
  name: 'ToolsExcelMemo',
  setup() {
    return () => (
      <ToolPageShell title="Excel 备忘录" description="函数、快捷键与技巧速查，点击条目复制。">
        <ContentMemoShell sections={EXCEL_MEMO} note="公式建议配合真实数据验证；动态数组函数需 Excel 365/2021+。" />
      </ToolPageShell>
    )
  }
})
