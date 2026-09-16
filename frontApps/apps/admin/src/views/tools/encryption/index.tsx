import { defineComponent, ref } from 'vue'
import { Button, Input, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { aesDecrypt, aesEncrypt } from '../utils/cryptoTools'

export const routeMeta: RouteMeta = {
  title: '加密/解密文本',
  description: 'AES-256-GCM 对称加解密（PBKDF2 派生密钥），全程本地不联网。',
  keywords: ['加密', '解密', 'aes', '对称加密'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Mode = 'encrypt' | 'decrypt'

/** AES 加解密（W5），内核见 utils/cryptoTools.ts（WebCrypto AES-GCM） */
export default defineComponent({
  name: 'ToolsEncryption',
  setup() {
    const mode = ref<Mode>('encrypt')
    const text = ref('')
    const secret = ref('')
    const output = ref('')
    const error = ref('')
    const busy = ref(false)

    const run = async () => {
      error.value = ''
      output.value = ''
      busy.value = true
      try {
        output.value = mode.value === 'encrypt'
          ? await aesEncrypt(text.value, secret.value)
          : await aesDecrypt(text.value, secret.value)
      } catch (e) {
        error.value = (e as Error).message
      } finally {
        busy.value = false
      }
    }

    return () => (
      <ToolPageShell title="加密/解密文本" description="AES-256-GCM（PBKDF2 10 万轮派生），密文自包含盐与 IV。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={mode.value}
              onChange={(e: { target: { value: Mode } }) => (mode.value = e.target.value)}
            >
              <Radio.Button value="encrypt">加密</Radio.Button>
              <Radio.Button value="decrypt">解密</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">{mode.value === 'encrypt' ? '明文' : '密文（v1.salt.iv.cipher）'}</span>
          <Input type="textarea"
            value={text.value}
            autoSize={{ minRows: 4, maxRows: 10 }}
            onChange={(e: { target: { value: string } }) => (text.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">密钥</span>
          <Input
            value={secret.value}
            type="password"
            placeholder="口令（用于派生密钥）"
            onChange={(e: { target: { value: string } }) => (secret.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Button type="primary" loading={busy.value} onClick={run}>
              {mode.value === 'encrypt' ? '加密' : '解密'}
            </Button>
          </div>
          {error.value ? (
            <>
              <div class="tool-plain__divider" />
              <div class="transform-pane__error" role="alert">{error.value}</div>
            </>
          ) : output.value ? (
            <>
              <div class="tool-plain__divider" />
              <div class="tool-plain__result-row">
                <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 3, maxRows: 8 }} />
                <Button type="primary" onClick={() => copyTextWithToast(output.value, '已复制结果')}>复制</Button>
              </div>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
