import { defineComponent, computed, ref } from 'vue'
import { Button, Input, InputNumber, TabPane, Tabs } from '@pkg/ui'
import bcrypt from 'bcryptjs'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: 'bcrypt 哈希',
  description: 'bcrypt 加盐哈希生成与字符串比对校验（轮数可调，默认 10）。',
  keywords: ['bcrypt', '哈希', '加盐', '密码存储'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** bcrypt（W5）：bcryptjs 本地计算；轮数越大越慢越安全（4~12） */
export default defineComponent({
  name: 'ToolsBcrypt',
  setup() {
    const activeTab = ref('hash')
    const password = ref('')
    const rounds = ref(10)
    const hashOutput = ref('')
    const busy = ref(false)

    const verifyInput = ref('')
    const verifyHash = ref('')
    const verifyResult = ref<null | boolean>(null)
    const verifyBusy = ref(false)

    const hash = async () => {
      if (!password.value) return
      busy.value = true
      await new Promise((resolve) => setTimeout(resolve, 0)) // 让 loading 先渲染
      try {
        hashOutput.value = await bcrypt.hash(password.value, rounds.value)
      } finally {
        busy.value = false
      }
    }

    const verify = async () => {
      if (!verifyInput.value || !verifyHash.value) return
      verifyBusy.value = true
      try {
        verifyResult.value = await bcrypt.compare(verifyInput.value, verifyHash.value.trim())
      } catch {
        verifyResult.value = null
      } finally {
        verifyBusy.value = false
      }
    }

    return () => (
      <ToolPageShell title="bcrypt 加密" description="生成加盐哈希 / 校验字符串，浏览器本地计算。">
        <Tabs v-model:activeKey={activeTab.value}>
          <TabPane key="hash" tab="生成哈希">
            <div class="tool-plain__panel">
              <div class="tool-plain__controls">
                <div class="tool-plain__field">
                  <span class="tool-plain__label">明文</span>
                  <Input
                    value={password.value}
                    placeholder="要哈希的文本"
                    onChange={(e: { target: { value: string } }) => (password.value = e.target.value)}
                  />
                </div>
                <div class="tool-plain__field">
                  <span class="tool-plain__label">成本轮数（4~12）</span>
                  <InputNumber
                    value={rounds.value}
                    min={4}
                    max={12}
                    precision={0}
                    onChange={(v: number | string | null) => (rounds.value = Math.min(12, Math.max(4, Math.floor(Number(v) || 10))))}
                  />
                </div>
                <Button type="primary" loading={busy.value} disabled={!password.value} onClick={hash}>
                  生成
                </Button>
              </div>
              {hashOutput.value ? (
                <>
                  <div class="tool-plain__divider" />
                  <div class="tool-plain__result-row">
                    <Input type="textarea" value={hashOutput.value} readonly autoSize={{ minRows: 2, maxRows: 4 }} />
                    <Button onClick={() => copyTextWithToast(hashOutput.value, '已复制哈希')}>复制</Button>
                  </div>
                </>
              ) : null}
              <p class="tool-plain__label">轮数每 +1 耗时翻倍；存储场景建议 10 以上。</p>
            </div>
          </TabPane>
          <TabPane key="verify" tab="比对校验">
            <div class="tool-plain__panel">
              <span class="tool-plain__label">待校验明文</span>
              <Input
                value={verifyInput.value}
                onChange={(e: { target: { value: string } }) => (verifyInput.value = e.target.value)}
              />
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">bcrypt 哈希（$2a$10$…）</span>
              <Input type="textarea"
                value={verifyHash.value}
                autoSize={{ minRows: 2, maxRows: 4 }}
                onChange={(e: { target: { value: string } }) => (verifyHash.value = e.target.value)}
              />
              <div class="tool-plain__divider" />
              <Button type="primary" loading={verifyBusy.value} disabled={!verifyInput.value || !verifyHash.value} onClick={verify}>
                校验
              </Button>
              {verifyResult.value !== null ? (
                <>
                  <div class="tool-plain__divider" />
                  <p class={`pwd-pane__label ${verifyResult.value ? '' : 'pwd-pane__fail'}`}>
                    {verifyResult.value ? '✅ 匹配' : '❌ 不匹配'}
                  </p>
                </>
              ) : null}
            </div>
          </TabPane>
        </Tabs>
      </ToolPageShell>
    )
  }
})
