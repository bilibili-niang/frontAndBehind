import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import ContentMemoShell from '../components/ContentMemoShell/index'
import { MIME_MEMO } from './data'

export const routeMeta: RouteMeta = {
  title: '文件类型查询',
  description: 'MIME 类型对照速查：文档、图片、音视频、压缩与常用 Content-Type。',
  keywords: ['mime', 'content-type', '文件类型', '后缀'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** MIME 速查（W3 E 类）：结构化数据见 ./data.ts，点击复制 MIME 值 */
export default defineComponent({
  name: 'ToolsMimeTypes',
  setup() {
    return () => (
      <ToolPageShell title="文件类型查询" description="扩展名与 MIME/Content-Type 对照，点击复制。">
        <ContentMemoShell sections={MIME_MEMO} note="点击条目复制 MIME 值；下载场景配 Content-Disposition: attachment。" />
      </ToolPageShell>
    )
  }
})
