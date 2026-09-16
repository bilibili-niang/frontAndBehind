import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { decodeSafelink } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '安全链接解码器',
  description: '还原 Outlook SafeLink 等跳转链接中的真实 URL。',
  keywords: ['safelink', 'outlook', '跳转链接', '还原'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** SafeLink 解码（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsSafelinkDecoder',
  setup() {
    const input = ref('')

    const output = computed(() => (input.value.trim() ? decodeSafelink(input.value) : ''))

    return () => (
      <ToolPageShell title="安全链接解码器" description="粘贴跳转链接（支持空格分隔多条），提取真实 URL。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">跳转链接</span>
          <Input type="textarea"
            value={input.value}
            placeholder="https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com…"
            autoSize={{ minRows: 4, maxRows: 10 }}
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">真实 URL</span>
          <div class="tool-plain__result-row">
            <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 3, maxRows: 8 }} />
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制真实链接')}>
              复制
            </Button>
          </div>
          <p class="tool-plain__label">识别 url= 查询参数并逐层解码；非跳转链接原样返回。</p>
        </div>
      </ToolPageShell>
    )
  }
})
