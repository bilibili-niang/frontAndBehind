import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import './index.scss'
import { computeBenchmark, type BenchSample } from '../utils/benchmarkStats'

export const routeMeta: RouteMeta = {
  title: '性能测试工具',
  description: '定义测试组与测量值（ms），统计均值/中位数/标准差并对比最快组。',
  keywords: ['基准测试', 'benchmark', '性能', '对比'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface EditableGroup {
  id: number
  name: string
  valuesText: string
}

let nextId = 3

const toSample = (g: EditableGroup): BenchSample => ({
  group: g.name,
  values: g.valuesText
    .split(/[\s,，;；]+/)
    .map(Number)
    .filter((v) => Number.isFinite(v) && v >= 0)
})

/** 性能测试工具（W4）：参考站同形态——组+测量值 → 统计对比表，内核见 utils/benchmarkStats.ts */
export default defineComponent({
  name: 'ToolsBenchmarkBuilder',
  setup() {
    const groups = ref<EditableGroup[]>([
      { id: 1, name: '方案 A', valuesText: '12.5 13.1 12.8' },
      { id: 2, name: '方案 B', valuesText: '18.2 17.9 18.5' }
    ])

    const stats = computed(() => computeBenchmark(groups.value.map(toSample)))
    const fastest = computed(() => stats.value[0]?.group ?? '')

    const addGroup = () => {
      groups.value = [...groups.value, { id: nextId, name: `方案 ${String.fromCharCode(64 + nextId) || nextId}`, valuesText: '' }]
      nextId += 1
    }
    const removeGroup = (id: number) => {
      groups.value = groups.value.filter((g) => g.id !== id)
    }

    return () => (
      <ToolPageShell title="性能测试工具" description="录入各测试组的多次测量值，自动统计对比。">
        <div class="tool-plain__panel">
          {groups.value.map((group, index) => (
            <div key={group.id} class="bench-pane__group">
              <div class="tool-plain__controls">
                <div class="tool-plain__field">
                  <span class="tool-plain__label">组名</span>
                  <Input
                    value={group.name}
                    onChange={(e: { target: { value: string } }) => {
                      groups.value = groups.value.map((g) => (g.id === group.id ? { ...g, name: e.target.value } : g))
                    }}
                  />
                </div>
                <div class="tool-plain__field bench-pane__values">
                  <span class="tool-plain__label">测量值（ms，空格/逗号分隔）</span>
                  <Input
                    value={group.valuesText}
                    placeholder="如 12.5 13.1 12.8"
                    onChange={(e: { target: { value: string } }) => {
                      groups.value = groups.value.map((g) => (g.id === group.id ? { ...g, valuesText: e.target.value } : g))
                    }}
                  />
                </div>
                <Button danger onClick={() => removeGroup(group.id)} disabled={groups.value.length <= 1}>
                  删除
                </Button>
              </div>
              {index < groups.value.length - 1 ? <div class="tool-plain__divider" /> : null}
            </div>
          ))}
          <div class="tool-plain__divider" />
          <Button onClick={addGroup}>+ 添加测试组</Button>
          <div class="tool-plain__divider" />
          {stats.value.length ? (
            <div class="csv-pane__table-wrap">
              <table class="csv-pane__table">
                <thead>
                  <tr>
                    <th>组名</th><th>次数</th><th>均值 (ms)</th><th>中位数</th><th>最小</th><th>最大</th><th>标准差</th><th>相对速度</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.value.map((row) => (
                    <tr key={row.group}>
                      <td>{row.group}{row.group === fastest.value ? ' 🏆' : ''}</td>
                      <td>{row.count}</td>
                      <td>{row.mean}</td>
                      <td>{row.median}</td>
                      <td>{row.min}</td>
                      <td>{row.max}</td>
                      <td>{row.stddev}</td>
                      <td>×{row.relative}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p class="tool-plain__label">录入测量值后自动统计</p>
          )}
          <p class="tool-plain__label">标准差越小数据越稳定；相对速度 ×1 为最快组。</p>
        </div>
      </ToolPageShell>
    )
  }
})
