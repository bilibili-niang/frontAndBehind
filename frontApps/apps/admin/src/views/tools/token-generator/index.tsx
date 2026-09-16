import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Input, InputNumber } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { buildTokenAlphabet, generateToken, type TokenCharset } from '../utils/securityUtils'

export const routeMeta: RouteMeta = {
  title: '令牌生成器',
  description: '本地 crypto 生成随机安全令牌，长度与字符集可调，支持批量。',
  keywords: ['令牌', 'token', '随机字符串', '密码生成'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 令牌生成器（W2）：长度 + 字符集 + 数量，内核见 utils/securityUtils.ts */
export default defineComponent({
  name: 'ToolsTokenGenerator',
  setup() {
    const length = ref(32)
    const count = ref(5)
    const charset = ref<TokenCharset>({ digits: true, lowercase: true, uppercase: true, symbols: false })
    const seed = ref(0)

    const error = computed(() => {
      try {
        buildTokenAlphabet(charset.value)
        return ''
      } catch (e) {
        return (e as Error).message
      }
    })

    const tokens = computed<string[]>(() => {
      void seed.value
      if (error.value) return []
      const alphabet = buildTokenAlphabet(charset.value)
      return Array.from({ length: count.value }, () => generateToken(length.value, alphabet))
    })
    const joined = computed(() => tokens.value.join('\n'))

    return () => (
      <ToolPageShell title="令牌生成器" description="本地 crypto 生成随机令牌，长度、字符集、数量可调。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">长度</span>
              <InputNumber
                value={length.value}
                min={4}
                max={128}
                precision={0}
                onChange={(v: number | string | null) =>
                  (length.value = Math.min(128, Math.max(4, Math.floor(Number(v) || 4))))
                }
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">数量</span>
              <InputNumber
                value={count.value}
                min={1}
                max={100}
                precision={0}
                onChange={(v: number | string | null) =>
                  (count.value = Math.min(100, Math.max(1, Math.floor(Number(v) || 1))))
                }
              />
            </div>
            <Button onClick={() => (seed.value += 1)}>刷新</Button>
          </div>
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">字符集</span>
          <div class="tool-plain__controls">
            {([
              ['digits', '数字'],
              ['lowercase', '小写字母'],
              ['uppercase', '大写字母'],
              ['symbols', '符号']
            ] as [keyof TokenCharset, string][]).map(([key, label]) => (
              <Checkbox
                key={key}
                checked={charset.value[key]}
                onChange={(e: { target: { checked: boolean } }) => (charset.value = { ...charset.value, [key]: e.target.checked })}
              >
                {label}
              </Checkbox>
            ))}
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : (
            <div class="tool-plain__result">
              <span class="tool-plain__label">生成结果（{tokens.value.length} 条）</span>
              <div class="tool-plain__result-row">
                <Input type="textarea"
                  value={joined.value}
                  readonly
                  autoSize={{ minRows: Math.min(8, tokens.value.length) }}
                />
                <Button type="primary" onClick={() => copyTextWithToast(joined.value, '已复制全部令牌')}>
                  复制全部
                </Button>
              </div>
            </div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
