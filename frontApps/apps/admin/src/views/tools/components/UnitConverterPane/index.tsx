import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Select } from '@pkg/ui'
import { UNIT_GROUPS, convertUnit, type UnitGroup } from '../../utils/unitConvert'
import { copyTextWithToast } from '../../utils/clipboard'

/**
 * 单位换算面板（W2 长度/质量/面积/能量 4 个转换器共用，2+ 工具消费阈值达成）：
 * 源单位+数值 → 目标单位实时换算（输入即算），下方附全部单位对照，点击行复制。
 */
export default defineComponent({
  name: 'ToolsUnitConverterPane',
  props: {
    groupKey: { type: String as () => UnitGroup['key'], required: true }
  },
  setup(props) {
    const group = computed<UnitGroup>(() => UNIT_GROUPS[props.groupKey])
    const valueText = ref('1')
    const fromKey = ref(group.value.units[Math.floor(group.value.units.length / 2)].key)
    const toKey = ref(group.value.units[group.value.units.length - 1].key)

    const options = computed(() => group.value.units.map((u) => ({ label: u.name, value: u.key })))
    const numericValue = computed(() => Number(valueText.value))

    const isValid = computed(() => valueText.value.trim() !== '' && Number.isFinite(numericValue.value))

    const result = computed(() =>
      isValid.value ? convertUnit(numericValue.value, group.value, fromKey.value, toKey.value) : NaN
    )

    /** 结果展示：按数量级自适应精度，去掉多余尾零 */
    const formatValue = (v: number): string => {
      if (!Number.isFinite(v)) return '—'
      if (v === 0) return '0'
      const abs = Math.abs(v)
      if (abs >= 1e12 || abs < 1e-9) return v.toExponential(6).replace(/\.?0+e/, 'e')
      const precision = abs >= 100 ? 4 : abs >= 1 ? 6 : 10
      return String(Number(v.toPrecision(precision)))
    }

    const fromName = computed(() => group.value.units.find((u) => u.key === fromKey.value)?.name ?? '')
    const toName = computed(() => group.value.units.find((u) => u.key === toKey.value)?.name ?? '')

    const resultText = computed(() =>
      isValid.value ? `${formatValue(result.value)} ${toName.value}` : '—'
    )

    return () => (
      <div class="tool-plain__panel">
        <div class="tool-plain__controls">
          <div class="tool-plain__field">
            <span class="tool-plain__label">数值</span>
            <Input
              value={valueText.value}
              placeholder="输入数值"
              onChange={(e: { target: { value: string } }) => (valueText.value = e.target.value)}
            />
          </div>
          <div class="tool-plain__field">
            <span class="tool-plain__label">源单位</span>
            <Select
              value={fromKey.value}
              options={options.value}
              showSearch
              class="unit-pane__select"
              onChange={(v: string) => (fromKey.value = v)}
            />
          </div>
          <div class="tool-plain__field">
            <span class="tool-plain__label">目标单位</span>
            <Select
              value={toKey.value}
              options={options.value}
              showSearch
              class="unit-pane__select"
              onChange={(v: string) => (toKey.value = v)}
            />
          </div>
        </div>
        <div class="tool-plain__divider" />
        <div class="tool-plain__result">
          <span class="tool-plain__label">
            换算结果（1 {fromName.value} ≈ {formatValue(convertUnit(1, group.value, fromKey.value, toKey.value))} {toName.value}）
          </span>
          <div class="tool-plain__result-row">
            <span class="tool-plain__big-number">{isValid.value ? formatValue(result.value) : '—'}</span>
            <span class="unit-pane__unit">{isValid.value ? toName.value : ''}</span>
            <Button
              type="primary"
              disabled={!isValid.value}
              onClick={() => copyTextWithToast(resultText.value, '已复制换算结果')}
            >
              复制结果
            </Button>
          </div>
        </div>
        <div class="tool-plain__divider" />
        <div class="tool-plain__result">
          <span class="tool-plain__label">全部单位对照（{group.value.title}，基准：{group.value.baseLabel}）</span>
          <div class="unit-pane__grid">
            {group.value.units.map((u) => (
              <button
                key={u.key}
                class="unit-pane__row"
                disabled={!isValid.value}
                onClick={() =>
                  copyTextWithToast(
                    `${formatValue(convertUnit(numericValue.value, group.value, fromKey.value, u.key))} ${u.name}`,
                    `已复制 ${u.name}`
                  )
                }
              >
                <span class="unit-pane__row-name">{u.name}</span>
                <span class="unit-pane__row-value">
                  {isValid.value ? formatValue(convertUnit(numericValue.value, group.value, fromKey.value, u.key)) : '—'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }
})
