import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { REGEX_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: '正则表达式速查表',
  description: '正则语法速查：字符类、量词、断言、分组、标志位与常用配方，点击复制。',
  keywords: ['正则', 'regex', '速查', '语法'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 正则速查表（W3 E 类）：结构化数据见 ./data.ts；交互测试见「正则表达式测试」工具 */
export default defineComponent({
  name: 'ToolsRegexMemo',
  setup() {
    return () => (
      <ToolPageShell title="正则表达式速查表" description="语法速查 + 常用配方，点击条目复制。">
        <ContentMemoShell sections={REGEX_MEMO} note="点击条目复制；配合「正则表达式测试」工具实时验证。" />
      </ToolPageShell>
    )
  }
})
