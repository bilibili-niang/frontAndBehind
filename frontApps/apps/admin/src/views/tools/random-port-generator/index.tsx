import { defineComponent, ref } from 'vue'
import { Button } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '随机端口生成器',
  description: '在 1024~65535 范围内生成随机端口，避开特权端口，一键复制。',
  keywords: ['端口', '随机', '开发工具'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const MIN_PORT = 1024
const MAX_PORT = 65535

const randomPort = () => Math.floor(Math.random() * (MAX_PORT - MIN_PORT + 1)) + MIN_PORT

/** 随机端口生成器（W1 验证工具）：刷新 + 复制 */
export default defineComponent({
  name: 'ToolsRandomPortGenerator',
  setup() {
    const port = ref(randomPort())

    return () => (
      <ToolPageShell
        title="随机端口生成器"
        description={`在 ${MIN_PORT}~${MAX_PORT} 范围内生成随机端口，避开特权端口。`}
      >
        <div class="tool-plain__panel">
          <div class="tool-plain__result-row">
            <span class="tool-plain__big-number">{port.value}</span>
            <div class="tool-plain__actions">
              <Button onClick={() => (port.value = randomPort())}>刷新</Button>
              <Button type="primary" onClick={() => copyTextWithToast(String(port.value), '已复制端口')}>
                复制
              </Button>
            </div>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
