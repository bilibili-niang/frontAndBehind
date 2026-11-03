import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { formatDate } from '@pkg/core'
import { CRON_PRESETS, getNextRun, validateCronExpression } from '@/utils/cronUtils'

export const routeMeta: RouteMeta = {
  title: '定时任务表达式生成',
  description: 'cron 表达式（5 字段）校验、常用模板与下次执行时间预览。',
  keywords: ['cron', 'crontab', '定时任务', '表达式', '下次执行'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const FIELD_LABELS = ['分（0-59）', '时（0-23）', '日（1-31）', '月（1-12）', '周（0-7，0/7=周日）']

/** cron 表达式工具（W2）：复用 src/utils/cronUtils（与后端同规则校验） */
export default defineComponent({
  name: 'ToolsCrontabGenerator',
  setup() {
    const expr = ref('0 9 * * 1-5')

    const fields = computed(() => expr.value.trim().split(/\s+/))

    const status = computed(() => {
      if (!expr.value.trim()) return { state: 'empty' as const }
      if (!validateCronExpression(expr.value)) {
        return { state: 'invalid' as const, message: '表达式非法：需为 5 字段（分 时 日 月 周），支持 * 、*/n、a-b、a,b,c' }
      }
      const next = getNextRun(expr.value)
      return { state: 'ok' as const, next: next ? formatDate(next) : '一年内无命中' }
    })

    const applyPreset = (value: string) => {
      expr.value = value
    }

    return () => (
      <ToolPageShell title="定时任务表达式生成" description="校验 5 字段 cron 表达式、快捷模板一键填入、预览下次执行时间。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">表达式</span>
          <div class="tool-plain__result-row">
            <Input
              value={expr.value}
              placeholder="*/5 * * * *"
              onChange={(e: { target: { value: string } }) => (expr.value = e.target.value)}
            />
            <Button type="primary" onClick={() => copyTextWithToast(expr.value.trim(), '已复制表达式')}>
              复制
            </Button>
          </div>
          {fields.value.length === 5 && status.value.state !== 'invalid' ? (
            <div class="cron-pane__fields">
              {fields.value.map((field, i) => (
                <Tag key={i}>{FIELD_LABELS[i]}：{field}</Tag>
              ))}
            </div>
          ) : null}
          <div class="tool-plain__divider" />
          {status.value.state === 'invalid' ? (
            <div class="transform-pane__error" role="alert">{status.value.message}</div>
          ) : status.value.state === 'ok' ? (
            <div class="unit-pane__row-static">
              <span class="unit-pane__row-name">下次执行</span>
              <span class="unit-pane__row-value">{status.value.next}</span>
            </div>
          ) : null}
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">常用模板</span>
          <div class="tool-plain__controls">
            {CRON_PRESETS.map((preset) => (
              <Button key={preset.expr} size="small" onClick={() => applyPreset(preset.expr)}>
                {preset.label}
              </Button>
            ))}
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
