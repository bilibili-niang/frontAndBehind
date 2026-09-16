import { defineComponent, ref } from 'vue'
import { Button, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '本地 IP 地址',
  description: '通过 WebRTC 枚举本机 IPv4/IPv6 地址（现代浏览器可能仅给出 mDNS 别名）。',
  keywords: ['ip', '本机', '内网', 'webrtc'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface CandidateInfo {
  address: string
  kind: '本地' | 'mDNS 别名'
  family: 'IPv4' | 'IPv6'
}

/** 本地 IP（W5 C 类）：WebRTC ICE candidate 枚举；Chrome 未授权时给 .local mDNS 名 */
export default defineComponent({
  name: 'ToolsLocalIpAddress',
  setup() {
    const candidates = ref<CandidateInfo[]>([])
    const running = ref(false)
    const error = ref('')

    const detect = () => {
      error.value = ''
      candidates.value = []
      running.value = true
      const pc = new RTCPeerConnection({ iceServers: [] })
      pc.createDataChannel('probe')
      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          running.value = false
          pc.close()
          if (!candidates.value.length) error.value = '未收集到任何候选地址（浏览器限制或网络不可用）'
          return
        }
        const candidate = event.candidate.candidate
        const match = candidate.match(/candidate:\S+ \d \S+ \d+ (\S+) \d+/)
        if (!match) return
        const address = match[1]
        if (address.includes('.local')) {
          pushUnique(address, 'mDNS 别名', 'IPv4')
        } else if (address.includes(':')) {
          pushUnique(address, '本地', 'IPv6')
        } else {
          pushUnique(address, '本地', 'IPv4')
        }
      }
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch((e) => {
          error.value = `探测失败：${(e as Error).message}`
          running.value = false
        })
    }

    const pushUnique = (address: string, kind: CandidateInfo['kind'], family: CandidateInfo['family']) => {
      if (candidates.value.some((c) => c.address === address)) return
      candidates.value = [...candidates.value, { address, kind, family }]
    }

    return () => (
      <ToolPageShell title="本地 IP 地址" description="WebRTC 枚举本机网络地址（不发任何数据出去）。">
        <div class="tool-plain__panel">
          <Button type="primary" loading={running.value} onClick={detect}>重新检测</Button>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : candidates.value.length ? (
            <div class="unit-pane__grid">
              {candidates.value.map((c) => (
                <button
                  key={c.address}
                  class="unit-pane__row"
                  onClick={() => copyTextWithToast(c.address, '已复制地址')}
                >
                  <span class="unit-pane__row-name">
                    {c.family} · {c.kind}
                  </span>
                  <span class="unit-pane__row-value">{c.address}</span>
                </button>
              ))}
            </div>
          ) : (
            <p class="tool-plain__label">点击「重新检测」开始</p>
          )}
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Tag>公网出口 IP 不在此列</Tag>
            <Tag color="orange">Chrome 默认以 mDNS 别名隐藏本机 IP</Tag>
          </div>
          <p class="tool-plain__label">
            说明：现代浏览器出于防追踪默认用 mDNS（xxx.local）替代真实内网 IP；想看真实 IP 需在浏览器设置中放行本站摄像头/网络权限。
          </p>
        </div>
      </ToolPageShell>
    )
  }
})
