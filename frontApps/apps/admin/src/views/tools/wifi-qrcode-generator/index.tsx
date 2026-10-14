import { defineComponent, ref, watch, watchEffect } from 'vue'
import { Button, Checkbox, Input, Radio } from '@pkg/ui'
import QRCode from 'qrcode'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { buildWifiPayload } from '../utils/qrPayloads'

export const routeMeta: RouteMeta = {
  title: 'WiFi 二维码',
  description: 'SSID/密码/加密方式生成扫码即连的 WiFi 二维码，全程本地。',
  keywords: ['wifi', '二维码', '扫码连网', '无线'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** WiFi 二维码（W4）：payload 内核见 utils/qrPayloads.ts（WIFI: 标准格式） */
export default defineComponent({
  name: 'ToolsWifiQrcodeGenerator',
  setup() {
    const ssid = ref('')
    const password = ref('')
    const encryption = ref<'WPA' | 'WEP' | 'nopass'>('WPA')
    const hidden = ref(false)
    const dataUrl = ref('')
    const error = ref('')

    // 构造副作用（写 error）放 watchEffect：computed 内写 ref 属规则禁止的反模式
    const payload = ref('')
    watchEffect(() => {
      try {
        payload.value = buildWifiPayload({
          ssid: ssid.value,
          password: password.value,
          encryption: encryption.value,
          hidden: hidden.value
        })
        error.value = ''
      } catch (e) {
        payload.value = ''
        error.value = (e as Error).message
      }
    })

    watch(payload, async (value) => {
      if (!value) {
        dataUrl.value = ''
        return
      }
      dataUrl.value = await QRCode.toDataURL(value, { width: 280, margin: 2, errorCorrectionLevel: 'M' })
    })

    const download = () => {
      if (!dataUrl.value) return
      const anchor = document.createElement('a')
      anchor.href = dataUrl.value
      anchor.download = `wifi-${ssid.value || 'qrcode'}.png`
      anchor.click()
    }

    return () => (
      <ToolPageShell title="WiFi 二维码生成" description="填 WiFi 信息生成二维码，手机扫码即可连网（密码不出浏览器）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">网络名称（SSID）</span>
              <Input
                value={ssid.value}
                placeholder="如 zandian-5g"
                onChange={(e: { target: { value: string } }) => (ssid.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">密码</span>
              <Input
                value={password.value}
                disabled={encryption.value === 'nopass'}
                placeholder="WiFi 密码"
                onChange={(e: { target: { value: string } }) => (password.value = e.target.value)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Radio.Group
              value={encryption.value}
              onChange={(e: { target: { value: 'WPA' | 'WEP' | 'nopass' } }) => (encryption.value = e.target.value)}
            >
              <Radio.Button value="WPA">WPA/WPA2</Radio.Button>
              <Radio.Button value="WEP">WEP</Radio.Button>
              <Radio.Button value="nopass">无密码</Radio.Button>
            </Radio.Group>
            <Checkbox checked={hidden.value} onChange={(e: { target: { checked: boolean } }) => (hidden.value = e.target.checked)}>
              隐藏网络
            </Checkbox>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : payload.value ? (
            <div class="qr-pane__result">
              <img class="qr-pane__image" src={dataUrl.value} alt="WiFi 二维码" />
              <div class="tool-plain__actions">
                <Button type="primary" onClick={download}>下载 PNG</Button>
                <Button onClick={() => copyTextWithToast(payload.value, '已复制 WIFI: 配置串')}>复制配置串</Button>
              </div>
            </div>
          ) : (
            <p class="tool-plain__label">填写 SSID 后自动生成</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
