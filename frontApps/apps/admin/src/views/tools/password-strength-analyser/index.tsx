import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { analyzePasswordStrength, generateStrongPassword } from '../utils/cryptoTools'

export const routeMeta: RouteMeta = {
  title: '密码强度分析仪',
  description: '密码强度分析（熵估算 + 弱模式检测）与一键生成强密码，本地分析。',
  keywords: ['密码', '强度', '弱密码', '生成密码'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 密码强度分析（W5），内核见 utils/cryptoTools.ts；强度条为本地实现（@pkg/ui 无 Progress 封装） */
export default defineComponent({
  name: 'ToolsPasswordStrengthAnalyser',
  setup() {
    const password = ref('')

    const analysis = computed(() => analyzePasswordStrength(password.value))

    const generate = () => {
      password.value = generateStrongPassword(16)
    }

    return () => (
      <ToolPageShell title="密码强度分析仪" description="输入密码即时评估（不联网、不存储），或一键生成强密码。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">密码</span>
          <Input
            value={password.value}
            placeholder="输入要分析的密码…"
            onChange={(e: { target: { value: string } }) => (password.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {password.value ? (
            <>
              <div class="pwd-pane__meter">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    class={`pwd-pane__seg pwd-pane__seg--${analysis.value.score > i ? `on-${analysis.value.score}` : 'off'}`}
                  />
                ))}
              </div>
              <span class="pwd-pane__label">
                强度：{analysis.value.label}（{analysis.value.score}/4）· 熵约 {analysis.value.entropyBits} bits
              </span>
              {analysis.value.issues.length ? (
                <>
                  <div class="tool-plain__divider" />
                  <span class="tool-plain__label">发现的问题</span>
                  <ul class="pwd-pane__issues">
                    {analysis.value.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : (
            <p class="tool-plain__label">输入密码后即时分析</p>
          )}
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Button type="primary" onClick={generate}>生成 16 位强密码</Button>
            <Button disabled={!password.value} onClick={() => copyTextWithToast(password.value, '已复制密码')}>复制当前</Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
