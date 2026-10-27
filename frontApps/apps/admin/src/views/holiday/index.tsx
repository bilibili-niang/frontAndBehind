import { computed, defineComponent, onMounted, onUnmounted, ref } from 'vue'
import { Empty, InputNumber, TimePicker, message } from '@pkg/ui'
import { useScrollAnimation } from '@/composables/useScrollAnimation'
import LandingHeader from '@/components/landing/LandingHeader'
import { HOLIDAYS, HOLIDAY_YEARS } from '@/constants/holidays'
import type { RouteMeta } from '@/router/routeMeta'
import { getHolidayStory } from './holidayData'
import { getAccent, getAccentClass } from './holidayTheme'
import {
  daysBetween,
  DEFAULT_WORK_SCHEDULE,
  formatDate,
  formatCountdown,
  getNextHoliday,
  getPaydayTarget,
  getRemainingWorkDays,
  getWorkdayTarget,
  getYearHolidays,
  persistWorkSchedule,
  readWorkSchedule,
  TIME_PATTERN,
  timeToMinutes,
  type WorkSchedule
} from './holidayUtils'
import '@/styles/scroll-animations.scss'
import './index.scss'

// 节假日数据与类型已抽取至 @/constants/holidays（与时间计算器共用同一数据源）

// ==================== 组件 ====================

export default defineComponent({
  name: 'HolidayCalculator',
  setup() {
    const { observeElements } = useScrollAnimation()

    const currentYear = new Date().getFullYear()
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const nextHoliday = ref<ReturnType<typeof getNextHoliday>>(null)

    // 年份切换（2026-10-05）：默认当前年；当年假日全部过完且下一年有数据时自动前进——
    // 国庆尾声用户就能看到 2027 年的节日（放假/调休安排以国务院公布为准，2027 条目暂无
    // days/restDays/workDays，卡片诚实显示「安排待公布」）
    const availableYears = HOLIDAY_YEARS
    const lastRestDayOf = (year: number): Date | null => {
      let last: Date | null = null
      for (const h of getYearHolidays(year)) {
        for (const rest of h.restDays ?? []) {
          const d = new Date(`${rest}T00:00:00`)
          if (!last || d > last) last = d
        }
        const d2 = new Date(`${h.date}T00:00:00`)
        if (!last || d2 > last) last = d2
      }
      return last
    }
    const defaultDisplayYear = (): number => {
      const lastRest = lastRestDayOf(currentYear)
      const yearDone = lastRest != null && today > lastRest
      if (yearDone && availableYears.includes(currentYear + 1)) return currentYear + 1
      return currentYear
    }
    const displayYear = ref(defaultDisplayYear())
    const yearHolidays = computed(() => getYearHolidays(displayYear.value))
    const remainingWorkDays = ref(0)
    const workSchedule = ref<WorkSchedule>(readWorkSchedule())
    const draftSchedule = ref<WorkSchedule>({ ...workSchedule.value })
    const showScheduleEditor = ref(false)
    const expandedStories = ref<Set<string>>(new Set())
    const now = ref(new Date())
    const workdayCountdown = computed(() => {
      const target = getWorkdayTarget(now.value, workSchedule.value)
      return { ...target, seconds: Math.max(0, Math.floor((target.target.getTime() - now.value.getTime()) / 1000)) }
    })
    const paydayCountdown = computed(() => {
      const target = getPaydayTarget(now.value, workSchedule.value.payDay)
      return { ...target, seconds: Math.max(0, Math.floor((target.target.getTime() - now.value.getTime()) / 1000)) }
    })

    const daysLeft = computed(() => nextHoliday.value?.daysLeft ?? 0)
    const daysLeftUnit = computed(() => (daysLeft.value === 0 ? '就是今天' : '天'))

    const todayInHoliday = computed(() => {
      const todayStr = formatDate(new Date())
      return HOLIDAYS.find(h => h.restDays?.includes(todayStr))
    })

    // Hero 月/日（来自下一个节假日）
    const heroDate = computed(() => {
      const next = nextHoliday.value
      if (!next) return { month: '', day: '' }
      const d = new Date(next.holiday.date)
      return { month: `${d.getMonth() + 1}月`, day: String(d.getDate()) }
    })

    // Hero 主色
    const heroAccent = computed(() =>
      nextHoliday.value ? getAccent(nextHoliday.value.holiday.name) : ''
    )

    const heroAccentStyle = computed(() => {
      const color = heroAccent.value
      return color ? { '--holiday-accent': color } : {}
    })

    const toggleStory = (key: string) => {
      const next = new Set(expandedStories.value)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      expandedStories.value = next
    }

    const saveSchedule = () => {
      const normalized: WorkSchedule = {
        startTime: TIME_PATTERN.test(draftSchedule.value.startTime) ? draftSchedule.value.startTime : DEFAULT_WORK_SCHEDULE.startTime,
        endTime: TIME_PATTERN.test(draftSchedule.value.endTime) ? draftSchedule.value.endTime : DEFAULT_WORK_SCHEDULE.endTime,
        payDay: Math.min(28, Math.max(1, Number(draftSchedule.value.payDay) || DEFAULT_WORK_SCHEDULE.payDay))
      }
      const nextSchedule = timeToMinutes(normalized.startTime) < timeToMinutes(normalized.endTime)
        ? normalized
        : { ...DEFAULT_WORK_SCHEDULE }

      if (!persistWorkSchedule(nextSchedule)) {
        message.error('设置保存失败，请检查浏览器存储权限')
        return
      }

      workSchedule.value = nextSchedule
      draftSchedule.value = { ...nextSchedule }
      showScheduleEditor.value = false
      message.success('设置已保存')
    }

    const resetSchedule = () => {
      const defaultSchedule = { ...DEFAULT_WORK_SCHEDULE }
      if (!persistWorkSchedule(defaultSchedule)) {
        message.error('恢复默认失败，请检查浏览器存储权限')
        return
      }

      workSchedule.value = defaultSchedule
      draftSchedule.value = defaultSchedule
      message.success('已恢复默认设置')
    }

    let timer: ReturnType<typeof setInterval> | undefined
    onMounted(() => {
      nextHoliday.value = getNextHoliday()
      remainingWorkDays.value = getRemainingWorkDays()
      timer = setInterval(() => {
        now.value = new Date()
        nextHoliday.value = getNextHoliday()
      }, 1000)
      observeElements()
    })
    onUnmounted(() => {
      if (timer) clearInterval(timer)
    })

    return () => (
      <div class="holiday-page">
        <LandingHeader />
        <div class="holiday-page__shell">
          {/* 头部统计卡片 */}
          <section class="holiday-page__hero" data-animate="reveal-up">
            {nextHoliday.value ? (
              <div
                class="holiday-page__hero-main"
                style={heroAccentStyle.value}
              >
                <div class="holiday-page__hero-date">
                  <span class="holiday-page__hero-date-month">{heroDate.value.month}</span>
                  <span class="holiday-page__hero-date-day">{heroDate.value.day}</span>
                </div>
                <div class="holiday-page__hero-info">
                  <div class="holiday-page__hero-eyebrow">距离下一个节假日</div>
                  <h1 class="holiday-page__hero-name">{nextHoliday.value.holiday.name}</h1>
                  <div class="holiday-page__hero-countdown">
                    <span class="holiday-page__hero-countdown-value">{daysLeft.value}</span>
                    <span class="holiday-page__hero-countdown-unit">{daysLeftUnit.value}</span>
                  </div>
                  <div class="holiday-page__hero-meta">
                    {nextHoliday.value.holiday.days != null && (
                      <span class="holiday-page__hero-chip">假期共 {nextHoliday.value.holiday.days} 天</span>
                    )}
                    {nextHoliday.value.holiday.restDays == null && (
                      <span class="holiday-page__hero-chip">安排待公布</span>
                    )}
                    {nextHoliday.value.holiday.workDays && nextHoliday.value.holiday.workDays.length > 0 && (
                      <span class="holiday-page__hero-chip">补班 {nextHoliday.value.holiday.workDays.length} 天</span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div class="holiday-page__hero-main">
                <Empty description="暂无节假日数据" />
              </div>
            )}

            <div class="holiday-page__hero-side">
              <div class="holiday-page__hero-side-label">本年剩余工作日</div>
              <div class="holiday-page__hero-side-value">{remainingWorkDays.value}</div>
              <div class="holiday-page__hero-side-unit">天</div>
            </div>

            {todayInHoliday.value && (
              <div class="holiday-page__holiday-badge">
                <span class="holiday-page__holiday-badge-dot" />
                <span class="holiday-page__holiday-badge-text">
                  正在 {todayInHoliday.value.name} 假期中，享受你的假期
                </span>
              </div>
            )}
          </section>

          <section class="holiday-page__rhythm" data-animate="fade-up" data-animate-delay="80">
            <div class="holiday-page__rhythm-heading">
              <div>
                <div class="holiday-page__rhythm-eyebrow">WORK RHYTHM</div>
                <h2 class="holiday-page__rhythm-title">工作节奏</h2>
              </div>
              <button class="holiday-page__schedule-toggle" type="button" onClick={() => { showScheduleEditor.value = !showScheduleEditor.value }}>
                {showScheduleEditor.value ? '收起设置' : '调整时间'}
              </button>
            </div>
            <div class="holiday-page__rhythm-grid">
              <div class="holiday-page__rhythm-card">
                <div class="holiday-page__rhythm-card-label">下班倒计时</div>
                <div class="holiday-page__rhythm-card-value">{formatCountdown(workdayCountdown.value.seconds)}</div>
                <div class="holiday-page__rhythm-card-meta">{workdayCountdown.value.status} · {workdayCountdown.value.targetLabel}</div>
              </div>
              <div class="holiday-page__rhythm-card holiday-page__rhythm-card--payday">
                <div class="holiday-page__rhythm-card-label">发薪倒计时</div>
                <div class="holiday-page__rhythm-card-value">{formatCountdown(paydayCountdown.value.seconds)}</div>
                <div class="holiday-page__rhythm-card-meta">每月 {workSchedule.value.payDay} 日 · {paydayCountdown.value.targetLabel}</div>
              </div>
            </div>
            {showScheduleEditor.value && (
              <div class="holiday-page__schedule-editor">
                <label class="holiday-page__schedule-field">
                  <span>上班时间</span>
                  <TimePicker
                    format="HH:mm"
                    valueFormat="HH:mm"
                    value={draftSchedule.value.startTime}
                    onChange={(value: string | null) => { draftSchedule.value.startTime = value || '' }}
                  />
                </label>
                <label class="holiday-page__schedule-field">
                  <span>下班时间</span>
                  <TimePicker
                    format="HH:mm"
                    valueFormat="HH:mm"
                    value={draftSchedule.value.endTime}
                    onChange={(value: string | null) => { draftSchedule.value.endTime = value || '' }}
                  />
                </label>
                <label class="holiday-page__schedule-field">
                  <span>发薪日</span>
                  <InputNumber
                    min={1}
                    max={28}
                    value={draftSchedule.value.payDay}
                    onUpdate:value={(value: number | null) => { draftSchedule.value.payDay = Number(value) || DEFAULT_WORK_SCHEDULE.payDay }}
                  />
                </label>
                <div class="holiday-page__schedule-actions">
                  <button class="holiday-page__schedule-button" type="button" onClick={saveSchedule}>保存设置</button>
                  <button class="holiday-page__schedule-button holiday-page__schedule-button--secondary" type="button" onClick={resetSchedule}>恢复默认</button>
                </div>
              </div>
            )}
          </section>

          {/* 节假日列表 */}
          <section class="holiday-page__list" data-animate="fade-up" data-animate-delay="100">
            <h2 class="holiday-page__section-title">
              <span class="holiday-page__section-title-text">{displayYear.value} 年节假日一览</span>
              <span class="holiday-page__section-title-count">共 {yearHolidays.value.length} 个</span>
            </h2>
            <div class="holiday-page__year-switcher" role="tablist" aria-label="切换年份">
              {availableYears.map((year) => (
                <button
                  key={year}
                  type="button"
                  role="tab"
                  aria-selected={displayYear.value === year}
                  class={{
                    'holiday-page__year-pill': true,
                    'is-active': displayYear.value === year
                  }}
                  onClick={() => (displayYear.value = year)}
                >
                  {year} 年
                </button>
              ))}
            </div>
            <div class="holiday-page__list-grid">
              {yearHolidays.value.map((holiday, index) => {
                const holidayDate = new Date(holiday.date)
                const month = holidayDate.getMonth() + 1
                const day = holidayDate.getDate()
                const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][holidayDate.getDay()]
                const accentClass = getAccentClass(holiday.name)
                const storyKey = `${holiday.name}-${holiday.date}`
                const story = getHolidayStory(holiday.name)
                const isStoryExpanded = expandedStories.value.has(storyKey)
                const storyPanelId = `holiday-story-${holiday.date}`

                // 依次错位入场，delay 在 100~500ms 间循环（滚动动画系统上限 600ms）

                // 计算距离该节假日的天数
                const targetDate = new Date(holiday.date)
                targetDate.setHours(0, 0, 0, 0)
                const diffDays = daysBetween(today, targetDate)
                let distanceText: string
                let distanceClass = 'holiday-page__card-distance'
                if (diffDays > 0) {
                  distanceText = `还有 ${diffDays} 天`
                  distanceClass += ' is-future'
                } else if (diffDays === 0) {
                  distanceText = '就是今天'
                  distanceClass += ' is-today'
                } else {
                  distanceText = `已过去 ${Math.abs(diffDays)} 天`
                  distanceClass += ' is-past'
                }

                return (
                  <div
                    key={`${holiday.name}-${holiday.date}`}
                    class={`holiday-page__card ${accentClass}${isStoryExpanded ? ' holiday-page__card--story-expanded' : ''}`}
                  >
                    <div class="holiday-page__card-summary-face">
                      <div class="holiday-page__card-header">
                        <div class="holiday-page__card-date">
                          <span class="holiday-page__card-month">{month}月</span>
                          <span class="holiday-page__card-day">{day}</span>
                        </div>
                        <div class="holiday-page__card-heading">
                          <h3 class="holiday-page__card-name">{holiday.name}</h3>
                          <div class="holiday-page__card-weekday">{weekday}</div>
                        </div>
                      </div>
                      <div class="holiday-page__card-details">
                        <div class="holiday-page__card-chips">
                          {holiday.days != null ? (
                            <span class="holiday-page__card-chip holiday-page__card-chip--rest">
                              放假 {holiday.days} 天
                            </span>
                          ) : (
                            <span class="holiday-page__card-chip holiday-page__card-chip--pending">
                              安排待公布
                            </span>
                          )}
                          {holiday.workDays && holiday.workDays.length > 0 && (
                            <span class="holiday-page__card-chip holiday-page__card-chip--work">
                              补班 {holiday.workDays.length} 天
                            </span>
                          )}
                        </div>
                        <div class={distanceClass}>{distanceText}</div>
                        <div class="holiday-page__card-story-summary">{story.summary}</div>
                        <button
                          class="holiday-page__card-story-toggle"
                          type="button"
                          aria-expanded={isStoryExpanded}
                          aria-controls={storyPanelId}
                          onClick={() => toggleStory(storyKey)}
                        >
                          展开故事
                        </button>
                      </div>
                    </div>
                    <div id={storyPanelId} class="holiday-page__card-story-face">
                      <div class="holiday-page__card-story-heading">
                        <span class="holiday-page__card-story-eyebrow">HOLIDAY STORY</span>
                        <h3 class="holiday-page__card-story-title">{holiday.name}</h3>
                      </div>
                      <div class="holiday-page__card-story-content">
                        <p>{story.content}</p>
                        <span class="holiday-page__card-story-source">页面内置节日资料整理</span>
                      </div>
                      <button
                        class="holiday-page__card-story-toggle holiday-page__card-story-toggle--close"
                        type="button"
                        aria-expanded={isStoryExpanded}
                        aria-controls={storyPanelId}
                        onClick={() => toggleStory(storyKey)}
                      >
                        收起故事
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '节假日计算',
  description: '计算距离节假日的天数，查看全年放假安排',
  keywords: ['节假日', '放假', '调休'],
  icon: 'calendar',
  order: 50,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}
