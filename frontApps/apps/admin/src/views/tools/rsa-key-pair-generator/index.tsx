import { defineComponent, ref } from 'vue'
import { Button, Input, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { generateRsaKeyPair, type RsaKeyPair } from '../utils/cryptoTools'

export const routeMeta: RouteMeta = {
  title: 'RSA 加密密钥生成',
  description: '本地生成 RSA 公私钥对（2048/3072/4096 位），PEM 格式导出。',
  keywords: ['rsa', '公钥', '私钥', '密钥对', 'pem'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** RSA 密钥对生成（W5），内核见 utils/cryptoTools.ts（WebCrypto） */
export default defineComponent({
  name: 'ToolsRsaKeyPairGenerator',
  setup() {
    const bits = ref<2048 | 3072 | 4096>(2048)
    const keyPair = ref<RsaKeyPair | null>(null)
    const busy = ref(false)
    const error = ref('')

    const generate = async () => {
      busy.value = true
      error.value = ''
      try {
        keyPair.value = await generateRsaKeyPair(bits.value)
      } catch (e) {
        error.value = (e as Error).message
      } finally {
        busy.value = false
      }
    }

    return () => (
      <ToolPageShell title="RSA 加密密钥生成" description="浏览器本地生成（WebCrypto，RSA-OAEP-256），私钥不出浏览器。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={bits.value}
              onChange={(e: { target: { value: 2048 | 3072 | 4096 } }) => (bits.value = Number(e.target.value) as 2048 | 3072 | 4096)}
            >
              <Radio.Button value={2048}>2048 位</Radio.Button>
              <Radio.Button value={3072}>3072 位</Radio.Button>
              <Radio.Button value={4096}>4096 位</Radio.Button>
            </Radio.Group>
            <Button type="primary" loading={busy.value} onClick={generate}>生成密钥对</Button>
          </div>
          {error.value ? (
            <>
              <div class="tool-plain__divider" />
              <div class="transform-pane__error" role="alert">{error.value}</div>
            </>
          ) : keyPair.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">公钥（PEM，{keyPair.value.bits} 位）</span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={keyPair.value.publicKeyPem} readonly autoSize={{ minRows: 4, maxRows: 8 }} />
                <Button onClick={() => copyTextWithToast(keyPair.value?.publicKeyPem ?? '', '已复制公钥')}>复制</Button>
              </div>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">私钥（PEM，请妥善保管）</span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={keyPair.value.privateKeyPem} readonly autoSize={{ minRows: 6, maxRows: 12 }} />
                <Button onClick={() => copyTextWithToast(keyPair.value?.privateKeyPem ?? '', '已复制私钥')}>复制</Button>
              </div>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
