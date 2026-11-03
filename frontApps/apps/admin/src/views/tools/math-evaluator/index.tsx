import { defineComponent, computed, ref } from 'vue'
import { Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { evaluateExpression } from '../utils/mathEval'

export const routeMeta: RouteMeta = {
  title: '数学计算器',
  description: '数学表达式实时求值：四则、幂、开方、三角（角度制）、对数、pi/e。',
  keywords: ['数学', '表达式', '计算器', '求值', '三角函数'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 数学计算器（W2）：输入即算，内核见 utils/mathEval.ts */
export default defineComponent({
  name: 'ToolsMathEvaluator',
  setup() {
    const expr = ref('1 + 2 * 3 ^ 2')

    const result = computed(() => {
      if (!expr.value.trim()) return { ok: true as const, text: '' }
      try {
        const value = evaluateExpression(expr.value)
        return { ok: true as const, text: String(Number(value.toPrecision(12))) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    return () => (
      <ToolPageShell title="数学计算器" description="输入表达式实时求值，支持函数与常量。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">表达式</span>
          <Input
            value={expr.value}
            placeholder="如 (1+2)*3、sin(30)、sqrt(2)^2、log(1000)"
            onChange={(e: { target: { value: string } }) => (expr.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <span class="tool-plain__big-number">{result.value.text || '—'}</span>
          )}
          <div class="tool-plain__divider" />
          <p class="tool-plain__label">
            支持运算：+ - * / % ^（幂）与括号；函数：sin/cos/tan/asin/acos/atan（角度制）、sqrt/cbrt、ln/log/log2、exp/abs/round/floor/ceil、min/max(a, b)；常量：pi、e
          </p>
        </div>
      </ToolPageShell>
    )
  }
})
