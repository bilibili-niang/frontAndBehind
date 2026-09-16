import { defineComponent, computed, ref } from 'vue'
import { Button, Input, InputNumber, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { generateMacAddresses, type MacOptions } from '../utils/ipMath'

export const routeMeta: RouteMeta = {
  title: 'MAC 地址生成',
  description: '批量生成随机 MAC 地址，可自定义前缀、大小写与分隔符。',
  keywords: ['mac', '物理地址', '随机', '生成'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** MAC 地址生成器（W2），内核见 utils/ipMath.ts */
export default defineComponent({
  name: 'ToolsMacAddressGenerator',
  setup() {
    const count = ref(5)
    const prefix = ref('')
    const upperCase = ref(false)
    const separator = ref<MacOptions['separator']>(':')
    const seed = ref(0)

    const error = computed(() => {
      try {
        generateMacAddresses({ count: 1, prefix: prefix.value, upperCase: false, separator: ':' })
        return ''
      } catch (e) {
        return (e as Error).message
      }
    })

    const macs = computed<string[]>(() => {
      void seed.value
      if (error.value) return []
      return generateMacAddresses({
        count: count.value,
        prefix: prefix.value.trim(),
        upperCase: upperCase.value,
        separator: separator.value
      })
    })
    const joined = computed(() => macs.value.join('\n'))

    return () => (
      <ToolPageShell title="MAC 地址生成" description="本地 crypto 批量生成随机 MAC 地址。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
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
            <div class="tool-plain__field">
              <span class="tool-plain__label">前缀（可空，如 aa:bb:cc）</span>
              <Input
                value={prefix.value}
                placeholder="留空则完全随机"
                onChange={(e: { target: { value: string } }) => (prefix.value = e.target.value)}
              />
            </div>
            <Button onClick={() => (seed.value += 1)}>刷新</Button>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Radio.Group
              value={separator.value}
              onChange={(e: { target: { value: MacOptions['separator'] } }) => (separator.value = e.target.value)}
            >
              <Radio.Button value=":">aa:bb:cc</Radio.Button>
              <Radio.Button value="-">aa-bb-cc</Radio.Button>
              <Radio.Button value="">aabbcc</Radio.Button>
            </Radio.Group>
            <Radio.Group
              value={upperCase.value ? 'upper' : 'lower'}
              onChange={(e: { target: { value: string } }) => (upperCase.value = e.target.value === 'upper')}
            >
              <Radio.Button value="lower">小写</Radio.Button>
              <Radio.Button value="upper">大写</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : (
            <div class="tool-plain__result">
              <span class="tool-plain__label">生成结果（{macs.value.length} 条）</span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={joined.value} readonly autoSize={{ minRows: 5, maxRows: 12 }} />
                <Button type="primary" onClick={() => copyTextWithToast(joined.value, '已复制全部 MAC')}>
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
