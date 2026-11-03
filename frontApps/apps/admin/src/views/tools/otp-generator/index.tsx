import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Button, Input, Radio, Select } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '../tool-plain.scss'
import './index.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { generateTotp } from '../utils/cryptoTools'

export const routeMeta: RouteMeta = {
  title: '动态密码生成器',
  description: 'TOTP 动态口令（RFC 6238）：base32 密钥 → 6/8 位滚动码，多算法可选。',
  keywords: ['totp', 'otp', '动态密码', '两步验证', '2fa'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const DIGIT_OPTIONS = [
  { label: '6 位', value: '6' },
  { label: '8 位', value: '8' }
]

const ALGORITHM_OPTIONS = [
  { label: 'SHA-1（最常见）', value: 'SHA-1' },
  { label: 'SHA-256', value: 'SHA-256' },
  { label: 'SHA-512', value: 'SHA-512' }
]

/** TOTP 生成器（W5），内核见 utils/cryptoTools.ts（RFC 6238） */
export default defineComponent({
  name: 'ToolsOtpGenerator',
  setup() {
    const secret = ref('JBSWY3DPEHPK3PXP')
    const digits = ref<'6' | '8'>('6')
    const algorithm = ref<'SHA-1' | 'SHA-256' | 'SHA-512'>('SHA-1')
    const code = ref('')
    const secondsRemaining = ref(0)
    const error = ref('')
    let timer = 0

    const tick = async () => {
      if (!secret.value.trim()) {
        code.value = ''
        error.value = ''
        return
      }
      try {
        const result = await generateTotp({
          secret: secret.value,
          digits: Number(digits.value) as 6 | 8,
          period: 30,
          algorithm: algorithm.value
        })
        code.value = result.code
        secondsRemaining.value = result.secondsRemaining
        error.value = ''
      } catch (e) {
        code.value = ''
        error.value = (e as Error).message
      }
    }

    onMounted(() => {
      void tick()
      timer = window.setInterval(tick, 1000)
    })
    onBeforeUnmount(() => window.clearInterval(timer))

    return () => (
      <ToolPageShell title="动态密码生成器" description="输入 base32 密钥，生成 30 秒滚动的 TOTP 动态码。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">密钥（base32）</span>
          <Input
            value={secret.value}
            placeholder="如 JBSWY3DPEHPK3PXP"
            onChange={(e: { target: { value: string } }) => (secret.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">位数</span>
              <Select value={digits.value} options={DIGIT_OPTIONS} class="unit-pane__select"
                onChange={(v: string) => (digits.value = v as '6' | '8')} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">算法</span>
              <Select value={algorithm.value} options={ALGORITHM_OPTIONS} class="unit-pane__select"
                onChange={(v: 'SHA-1' | 'SHA-256' | 'SHA-512') => (algorithm.value = v)} />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : code.value ? (
            <div class="otp-pane__result">
              <button
                class="tool-plain__big-number otp-pane__code"
                onClick={() => copyTextWithToast(code.value, '已复制动态码')}
              >
                {code.value}
              </button>
              <span class="pwd-pane__label">{secondsRemaining.value}s 后刷新</span>
              <Button onClick={() => copyTextWithToast(code.value, '已复制动态码')}>复制动态码</Button>
            </div>
          ) : (
            <p class="tool-plain__label">输入密钥后自动生成</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
