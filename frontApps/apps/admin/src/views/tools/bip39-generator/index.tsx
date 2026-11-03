import { defineComponent, ref } from 'vue'
import { Button, Radio } from '@pkg/ui'
import { generateMnemonic } from '@scure/bip39'
// bip39 2.4.0 的 exports 子路径带 .js 后缀（严格 exports 匹配）
import { wordlist } from '@scure/bip39/wordlists/english.js'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '../tool-plain.scss'
import './index.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '助记词密码生成器',
  description: 'BIP39 助记词生成（12/15/18/21/24 词，128~256 位熵），本地 crypto 随机。',
  keywords: ['bip39', '助记词', 'mnemonic', '钱包'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Strength = 128 | 160 | 192 | 224 | 256

const STRENGTH_WORDS: Record<Strength, string> = {
  128: '12 词',
  160: '15 词',
  192: '18 词',
  224: '21 词',
  256: '24 词'
}

/** BIP39 助记词生成（W5）：@scure/bip39（含英文词表），展示序号便于抄写 */
export default defineComponent({
  name: 'ToolsBip39Generator',
  setup() {
    const strength = ref<Strength>(128)
    const mnemonic = ref('')
    const error = ref('')

    const generate = () => {
      try {
        mnemonic.value = generateMnemonic(wordlist, strength.value)
        error.value = ''
      } catch (e) {
        error.value = (e as Error).message
      }
    }

    generate()

    return () => (
      <ToolPageShell title="助记词密码生成器" description="按熵位数生成 BIP39 助记词（本地生成，请勿用于真实资产）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={strength.value}
              onChange={(e: { target: { value: Strength } }) => {
                strength.value = Number(e.target.value) as Strength
                generate()
              }}
            >
              {([128, 160, 192, 224, 256] as Strength[]).map((s) => (
                <Radio.Button key={s} value={s}>
                  {STRENGTH_WORDS[s]}（{s} 位熵）
                </Radio.Button>
              ))}
            </Radio.Group>
            <Button onClick={generate}>重新生成</Button>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : (
            <>
              <ol class="bip39-pane__list">
                {mnemonic.value.split(' ').map((word, i) => (
                  <li key={`${word}-${i}`} class="bip39-pane__word">
                    <span class="bip39-pane__index">{i + 1}</span>
                    {word}
                  </li>
                ))}
              </ol>
              <div class="transform-pane__actions">
                <Button type="primary" onClick={() => copyTextWithToast(mnemonic.value, '已复制助记词')}>
                  复制助记词
                </Button>
              </div>
              <p class="tool-plain__label">
                ⚠️ 助记词即资产控制权：离线抄写保管，切勿截图/联网存储。本工具仅供学习演示。
              </p>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
