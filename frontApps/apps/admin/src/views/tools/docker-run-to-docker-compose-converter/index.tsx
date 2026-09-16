import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { dockerRunToCompose } from '../utils/formatTools'

export const routeMeta: RouteMeta = {
  title: 'Docker 命令转配置文件',
  description: 'docker run 命令转 docker-compose.yml（常用参数映射，附差异提示）。',
  keywords: ['docker', 'compose', 'docker run', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** docker run → compose（W5），内核见 utils/formatTools.ts */
export default defineComponent({
  name: 'ToolsDockerRunToCompose',
  setup() {
    const input = ref('docker run -d --name web -p 8080:80 -v /srv/html:/usr/share/nginx/html:ro --restart unless-stopped nginx:alpine')

    const result = computed(() => {
      if (!input.value.trim()) return null
      try {
        return { ok: true as const, ...dockerRunToCompose(input.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    const download = () => {
      if (!result.value?.ok) return
      const blob = new Blob([result.value.yaml], { type: 'text/yaml' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'docker-compose.yml'
      anchor.click()
      URL.revokeObjectURL(url)
    }

    return () => (
      <ToolPageShell title="Docker 命令转配置文件" description="粘贴 docker run，生成等价 compose 配置。">
        <div class="tool-plain__panel">
          <Input type="textarea"
            value={input.value}
            autoSize={{ minRows: 3, maxRows: 8 }}
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value ? (
            <p class="tool-plain__label">输入命令后自动转换</p>
          ) : !result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <>
              {result.value.warnings.length ? (
                <>
                  <div class="tool-plain__controls">
                    {result.value.warnings.map((w) => (
                      <Tag key={w} color="orange">{w}</Tag>
                    ))}
                  </div>
                  <div class="tool-plain__divider" />
                </>
              ) : null}
              <Input type="textarea" value={result.value.yaml} readonly autoSize={{ minRows: 8, maxRows: 20 }} />
              <div class="transform-pane__actions">
                <Button type="primary" onClick={() => copyTextWithToast(result.value?.ok ? result.value.yaml : '', '已复制 compose 配置')}>
                  复制
                </Button>
                <Button onClick={download}>下载 docker-compose.yml</Button>
              </div>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
