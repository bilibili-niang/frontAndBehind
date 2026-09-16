import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { normalizeEmails } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '邮箱整理',
  description: '批量邮箱规范化：去引号、统一分隔、去重、排序，识别非法项。',
  keywords: ['邮箱', 'email', '规范化', '去重', '整理'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 邮箱整理（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsEmailNormalizer',
  setup() {
    const input = ref('"Zhang San" <Zhang@Example.com>, zhang@example.com; LI@Example.com')
    const toLowerCase = ref(true)
    const dedupe = ref(true)
    const sort = ref(false)

    const result = computed(() =>
      normalizeEmails(input.value, {
        toLowerCase: toLowerCase.value,
        dedupe: dedupe.value,
        sort: sort.value
      })
    )

    const joined = computed(() => result.value.emails.join('\n'))

    return () => (
      <ToolPageShell title="邮箱整理" description="粘贴混合分隔的邮箱批量清洗，逐行输出。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">输入（支持换行/逗号/分号分隔）</span>
          <Input type="textarea"
            value={input.value}
            autoSize={{ minRows: 5, maxRows: 12 }}
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Checkbox checked={toLowerCase.value} onChange={(e: { target: { checked: boolean } }) => (toLowerCase.value = e.target.checked)}>
              转小写
            </Checkbox>
            <Checkbox checked={dedupe.value} onChange={(e: { target: { checked: boolean } }) => (dedupe.value = e.target.checked)}>
              去重
            </Checkbox>
            <Checkbox checked={sort.value} onChange={(e: { target: { checked: boolean } }) => (sort.value = e.target.checked)}>
              排序
            </Checkbox>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Tag color="green">有效 {result.value.emails.length}</Tag>
            {result.value.invalid.length ? <Tag color="red">无效 {result.value.invalid.length}</Tag> : null}
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__result-row">
            <Input type="textarea" value={joined.value} readonly autoSize={{ minRows: 5, maxRows: 12 }} />
            <div class="tool-plain__actions">
              <Button type="primary" disabled={!joined.value} onClick={() => copyTextWithToast(joined.value, '已复制全部邮箱')}>
                复制
              </Button>
              <Button onClick={() => (input.value = '')}>清空</Button>
            </div>
          </div>
          {result.value.invalid.length ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">无效项（未通过格式校验）</span>
              <Input type="textarea" value={result.value.invalid.join('\n')} readonly autoSize={{ minRows: 2, maxRows: 6 }} />
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
