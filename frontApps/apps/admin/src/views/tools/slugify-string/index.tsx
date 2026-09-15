import { defineComponent, computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '字符串转网址格式',
  description: '把任意字符串转成 URL 友好的 slug：小写、空白转连字符、剔除特殊字符。',
  keywords: ['slug', '网址', 'url', '字符串转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const dash = '-'

/**
 * slug 化（FR 对标参考站 slugify-string）：小写 → 空白折叠为 '-' →
 * 剔除 URL 不安全字符（保留 Unicode 字母数字，中文友好）→ 去首尾连字符。
 */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, dash)
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-{2,}/g, dash)
    .replace(/^-+|-+$/g, '')
}

export default defineComponent({
  name: 'ToolsSlugifyString',
  setup() {
    const text = ref('')

    const slug = computed(() => slugify(text.value))

    return () => (
      <ToolPageShell
        title="字符串转网址格式"
        description="把任意字符串转成 URL 友好的 slug：小写、空白转连字符、剔除特殊字符。"
      >
        <div class="tool-plain__panel">
          <label class="tool-plain__field">
            <span class="tool-plain__label">待转换的字符串</span>
            <Input type="textarea"
              value={text.value}
              placeholder="例如：攒点工具 Time Calculator!"
              autoSize={{ minRows: 3 }}
              onChange={(e: { target: { value: string } }) => (text.value = e.target.value)}
            />
          </label>
          <div class="tool-plain__divider" />
          <div class="tool-plain__result">
            <span class="tool-plain__label">Slug 结果</span>
            <div class="tool-plain__result-row">
              <Input value={slug.value} readonly />
              <Button type="primary" disabled={!slug.value} onClick={() => copyTextWithToast(slug.value, '已复制 Slug')}>
                复制
              </Button>
            </div>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
