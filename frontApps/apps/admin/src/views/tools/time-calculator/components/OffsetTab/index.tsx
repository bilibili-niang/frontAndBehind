import { defineComponent, computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { useRoute, useRouter } from 'vue-router'
import { DatePicker, InputNumber, Radio, Select, Button, message } from '@pkg/ui'
import {
  computeOffset,
  formatDateTime,
  OFFSET_LIMITS,
  type OffsetUnit
} from '../../utils/timeMath'

const FMT = 'YYYY-MM-DD HH:mm:ss'

const UNIT_OPTIONS: { label: string; value: OffsetUnit }[] = [
  { label: '秒', value: 'second' },
  { label: '分钟', value: 'minute' },
  { label: '小时', value: 'hour' },
  { label: '天', value: 'day' },
  { label: '周', value: 'week' }
]

const isOffsetUnit = (v: unknown): v is OffsetUnit =>
  typeof v === 'string' && v in OFFSET_LIMITS

/**
 * Tab 二「时间加减」（FR-C1~C7）：起始时间 + 加/减 + 数量 + 单位 → 结果时间。
 * 单位表冻结五个（秒/分钟/小时/天/周）；数量按单位分档钳制；结果一键复制。
 */
export default defineComponent({
  name: 'ToolsOffsetTab',
  setup() {
    const route = useRoute()
    const router = useRouter()

    const baseStr = ref(dayjs().format(FMT))
    const direction = ref<'add' | 'sub'>(
      route.query.dir === 'sub' ? 'sub' : 'add'
    )
    const unit = ref<OffsetUnit>(isOffsetUnit(route.query.unit) ? route.query.unit : 'hour')
    const amount = ref<number>(Number(route.query.amount) > 0 ? Math.floor(Number(route.query.amount)) : 1)

    const copying = ref(false)

    // FR-A7：状态进 URL
    watch([direction, unit, amount], () => {
      router
        .replace({
          query: {
            ...route.query,
            tab: 'offset',
            dir: direction.value,
            unit: unit.value,
            amount: String(amount.value)
          }
        })
        .catch(() => {})
    })

    const base = computed(() => dayjs(baseStr.value))
    const inputValid = computed(() => base.value.isValid())
    const result = computed(() =>
      inputValid.value
        ? computeOffset(base.value, direction.value, amount.value, unit.value)
        : null
    )
    const resultText = computed(() =>
      result.value ? formatDateTime(result.value.result) : ''
    )

    const fallbackCopy = (text: string) => {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    }

    const copyResult = async () => {
      if (!resultText.value || copying.value) return
      copying.value = true
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(resultText.value)
          message.success('已复制结果时间')
        } else {
          fallbackCopy(resultText.value)
          message.success('已复制结果时间')
        }
      } catch {
        const ok = fallbackCopy(resultText.value)
        if (ok) message.success('已复制结果时间')
        else message.warning('复制失败，请手动选择结果文本复制')
      } finally {
        copying.value = false
      }
    }

    return () => {
      const r = result.value
      return (
        <div class="time-calc__panel">
          <div class="time-calc__inputs">
            <label class="time-calc__field">
              <span class="time-calc__field-label">起始时间</span>
              <DatePicker
                value={baseStr.value}
                format={FMT}
                valueFormat={FMT}
                showTime
                placeholder="选择起始时间"
                onChange={(v: string) => (baseStr.value = v ?? dayjs().format(FMT))}
              />
            </label>
          </div>

          <div class="time-calc__offset-row">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: 'add' | 'sub' } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="add">加</Radio.Button>
              <Radio.Button value="sub">减</Radio.Button>
            </Radio.Group>
            <InputNumber
              class="time-calc__amount"
              value={amount.value}
              min={1}
              max={OFFSET_LIMITS[unit.value]}
              precision={0}
              onChange={(v: number | string | null) => (amount.value = Math.max(1, Math.floor(Number(v) || 1)))}
            />
            <Select
              class="time-calc__unit"
              value={unit.value}
              options={UNIT_OPTIONS}
              onChange={(v: OffsetUnit) => {
                if (isOffsetUnit(v)) {
                  unit.value = v
                  // 切换单位后数量按新上限再钳制一次
                  amount.value = Math.min(amount.value, OFFSET_LIMITS[v])
                }
              }}
            />
          </div>

          <div class="time-calc__divider" />

          <section class="time-calc__section">
            <h3 class="time-calc__section-title">结果时间</h3>
            {!r ? (
              <p class="time-calc__muted">选择起始时间后自动计算</p>
            ) : (
              <>
                <div class="time-calc__offset-result">
                  <p class="time-calc__result-main">{resultText.value}</p>
                  <Button size="small" onClick={copyResult}>
                    复制
                  </Button>
                </div>
                <p class="time-calc__result-sub">{r.relativeLabel}</p>
              </>
            )}
          </section>
        </div>
      )
    }
  }
})
