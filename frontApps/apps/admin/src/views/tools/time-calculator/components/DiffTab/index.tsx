import { defineComponent, computed, ref, watch } from 'vue'
import dayjs, { Dayjs } from 'dayjs'
import { useRoute, useRouter } from 'vue-router'
import { DatePicker, Radio, Tag, Empty } from '@pkg/ui'
import { computeDiff, formatDateTime, type WorkdayMode } from '../../utils/timeMath'
import { HOLIDAY_YEARS } from '@/constants/holidays'

const FMT = 'YYYY-MM-DD HH:mm:ss'

const pad = (n: number) => String(n).padStart(2, '0')

/** now ± N 天的本地格式化串（默认值用，秒级） */
const defaultStamp = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * 86400_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** query 里的日期串校验（合法才收） */
const normalizeQueryDate = (v: unknown): string | null => {
  if (typeof v !== 'string') return null
  return dayjs(v).isValid() ? dayjs(v).format(FMT) : null
}

const toDayjs = (v: string) => dayjs(v)

/**
 * Tab 一「两个时间之差」（FR-B1~B9）：输入即算；
 * 倒置区间自动交换 + 提示条；工作日支持调休/纯星期双口径；节假日逐日清单。
 */
export default defineComponent({
  name: 'ToolsDiffTab',
  setup() {
    const route = useRoute()
    const router = useRouter()

    const startStr = ref(normalizeQueryDate(route.query.start) ?? defaultStamp(-7))
    const endStr = ref(normalizeQueryDate(route.query.end) ?? defaultStamp(0))
    const mode = ref<WorkdayMode>(route.query.mode === 'weekday' ? 'weekday' : 'tiaoxiu')

    // FR-A7：状态进 URL，刷新/分享不丢
    watch([startStr, endStr, mode], () => {
      router
        .replace({
          query: { ...route.query, tab: 'diff', start: startStr.value, end: endStr.value, mode: mode.value }
        })
        .catch(() => {})
    })

    // 外部导航（分享链接）同步入参；值相同不会成环
    watch(
      () => route.query,
      (q) => {
        const s = normalizeQueryDate(q.start)
        if (s && s !== startStr.value) startStr.value = s
        const e = normalizeQueryDate(q.end)
        if (e && e !== endStr.value) endStr.value = e
        if ((q.mode === 'weekday' || q.mode === 'tiaoxiu') && q.mode !== mode.value) mode.value = q.mode
      }
    )

    const start = computed(() => toDayjs(startStr.value))
    const end = computed(() => toDayjs(endStr.value))
    const inputValid = computed(() => start.value.isValid() && end.value.isValid())
    const result = computed(() =>
      inputValid.value ? computeDiff(start.value, end.value, mode.value) : null
    )

    const holidayNote = computed(() =>
      HOLIDAY_YEARS.length
        ? `注：节假日按调休真实连休口径统计（已收录 ${HOLIDAY_YEARS.join('、')} 年）；具体安排以国务院官方公布为准。`
        : '注：具体调休安排以国务院官方公布为准。'
    )

    return () => {
      const r = result.value
      return (
        <div class="time-calc__panel">
          <div class="time-calc__inputs">
            <label class="time-calc__field">
              <span class="time-calc__field-label">开始时间</span>
              <DatePicker
                value={startStr.value}
                format={FMT}
                valueFormat={FMT}
                showTime
                placeholder="选择开始时间"
                onChange={(v: string) => (startStr.value = v ?? '')}
              />
            </label>
            <label class="time-calc__field">
              <span class="time-calc__field-label">结束时间</span>
              <DatePicker
                value={endStr.value}
                format={FMT}
                valueFormat={FMT}
                showTime
                placeholder="选择结束时间"
                onChange={(v: string) => (endStr.value = v ?? '')}
              />
            </label>
          </div>

          {!r ? (
            <Empty description="选择时间后自动计算" />
          ) : (
            <>
              {r.swapped ? (
                <div class="time-calc__notice" role="status">
                  结束时间早于开始时间，已自动交换为「{formatDateTime(end.value)} →{' '}
                  {formatDateTime(start.value)}」继续计算
                </div>
              ) : null}

              <div class="time-calc__divider" />

              <section class="time-calc__section">
                <h3 class="time-calc__section-title">时间间隔</h3>
                <p class="time-calc__result-main">
                  {r.breakdown.days} 天 {r.breakdown.hours} 小时 {r.breakdown.minutes} 分钟{' '}
                  {r.breakdown.seconds} 秒
                </p>
                <p class="time-calc__result-sub">
                  共 {r.totalHours} 小时（{r.totalMinutes} 分钟 / {r.totalSeconds} 秒）
                </p>
              </section>

              <section class="time-calc__section">
                <div class="time-calc__section-head">
                  <h3 class="time-calc__section-title">日期区间统计</h3>
                  <Radio.Group
                    value={mode.value}
                    onChange={(e: { target: { value: WorkdayMode } }) => (mode.value = e.target.value)}
                  >
                    <Radio.Button value="tiaoxiu">调休口径</Radio.Button>
                    <Radio.Button value="weekday">纯星期</Radio.Button>
                  </Radio.Group>
                </div>
                <div class="time-calc__stats">
                  <div class="time-calc__stat">
                    <span class="time-calc__stat-num">{r.stats.totalDays}</span>
                    <span class="time-calc__stat-label">总天数</span>
                  </div>
                  <div class="time-calc__stat">
                    <span class="time-calc__stat-num">{r.stats.workdays}</span>
                    <span class="time-calc__stat-label">
                      工作日{mode.value === 'tiaoxiu' ? '（调休口径）' : '（周一至五）'}
                    </span>
                  </div>
                  <div class="time-calc__stat">
                    <span class="time-calc__stat-num">{r.stats.weekendDays}</span>
                    <span class="time-calc__stat-label">周末</span>
                  </div>
                  <div class="time-calc__stat">
                    <span class="time-calc__stat-num">{r.stats.weeks}</span>
                    <span class="time-calc__stat-label">自然周数</span>
                  </div>
                </div>
              </section>

              <section class="time-calc__section">
                <h3 class="time-calc__section-title">区间内的中国法定节假日</h3>
                {r.tooLarge ? (
                  <p class="time-calc__muted">区间跨度超过 100 年，已跳过逐日统计</p>
                ) : r.holidays.length ? (
                  <div class="time-calc__holidays">
                    {r.holidays.map((h) => (
                      <span key={h.date} class="time-calc__holiday-item">
                        <Tag class="time-calc__holiday-tag">{h.name}</Tag>
                        {h.date}（{h.weekday}）
                      </span>
                    ))}
                  </div>
                ) : (
                  <p class="time-calc__muted">该区间内没有法定节假日</p>
                )}
                {r.missingYears.length ? (
                  <p class="time-calc__warning">
                    {r.missingYears.join('、')} 年节假日数据暂未收录，相关统计以纯星期口径为准
                  </p>
                ) : null}
                <p class="time-calc__footnote">{holidayNote.value}</p>
              </section>
            </>
          )}
        </div>
      )
    }
  }
})
