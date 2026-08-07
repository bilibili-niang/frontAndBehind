import { computed, defineComponent, onMounted, ref } from 'vue'
import { Empty } from '@pkg/ui'
import { useScrollAnimation } from '@/composables/useScrollAnimation'
import LandingHeader from '@/components/landing/LandingHeader'
import type { RouteMeta } from '@/router/routeMeta'
import '@/styles/scroll-animations.scss'
import './index.scss'

// ==================== 节假日数据定义 ====================

interface Holiday {
  name: string
  date: string // YYYY-MM-DD
  days: number // 放假天数
  workDays?: string[] // 调休补班日期（如 ['2025-01-26']）
  restDays?: string[] // 实际休息日期（包含周末）
  /** 视觉色调：用于卡片左侧条 + 月日徽章背景，留空则用主色 */
  accent?: string
}

// 中国传统/现代节日主色调
const FESTIVAL_COLORS: Record<string, string> = {
  元旦: '#ef4444',
  春节: '#dc2626',
  元宵节: '#f59e0b',
  清明节: '#10b981',
  劳动节: '#0d9488',
  端午节: '#16a34a',
  七夕节: '#ec4899',
  中秋节: '#f59e0b',
  重阳节: '#ea580c',
  国庆节: '#dc2626',
  中秋: '#f59e0b',
  国庆: '#dc2626'
}

const HOLIDAYS: Holiday[] = [
  // 2025年
  { name: '元旦', date: '2025-01-01', days: 1 },
  {
    name: '春节',
    date: '2025-01-29',
    days: 8,
    workDays: ['2025-01-26', '2025-02-08'],
    restDays: [
      '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31',
      '2025-02-01', '2025-02-02', '2025-02-03', '2025-02-04'
    ]
  },
  {
    name: '清明节',
    date: '2025-04-04',
    days: 3,
    workDays: ['2025-04-06'],
    restDays: ['2025-04-04', '2025-04-05', '2025-04-06']
  },
  {
    name: '劳动节',
    date: '2025-05-01',
    days: 5,
    workDays: ['2025-04-27'],
    restDays: ['2025-05-01', '2025-05-02', '2025-05-03', '2025-05-04', '2025-05-05']
  },
  {
    name: '端午节',
    date: '2025-05-31',
    days: 3,
    workDays: ['2025-05-26'],
    restDays: ['2025-05-31', '2025-06-01', '2025-06-02']
  },
  {
    name: '中秋节',
    date: '2025-10-06',
    days: 3,
    workDays: ['2025-10-12'],
    restDays: ['2025-10-06', '2025-10-07', '2025-10-08']
  },
  {
    name: '国庆节',
    date: '2025-10-01',
    days: 8,
    workDays: ['2025-09-28', '2025-10-11'],
    restDays: [
      '2025-10-01', '2025-10-02', '2025-10-03', '2025-10-04',
      '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08'
    ]
  },
  // 2026年
  { name: '元旦', date: '2026-01-01', days: 1 },
  {
    name: '春节',
    date: '2026-02-17',
    days: 8,
    workDays: ['2026-02-14', '2026-02-28'],
    restDays: [
      '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
      '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23'
    ]
  },
  {
    name: '清明节',
    date: '2026-04-05',
    days: 3,
    workDays: ['2026-04-05'],
    restDays: ['2026-04-04', '2026-04-05', '2026-04-06']
  },
  {
    name: '劳动节',
    date: '2026-05-01',
    days: 5,
    workDays: ['2026-04-26'],
    restDays: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05']
  },
  {
    name: '端午节',
    date: '2026-06-19',
    days: 3,
    workDays: ['2026-06-13'],
    restDays: ['2026-06-19', '2026-06-20', '2026-06-21']
  },
  {
    name: '中秋节',
    date: '2026-09-25',
    days: 3,
    workDays: ['2026-09-19'],
    restDays: ['2026-09-25', '2026-09-26', '2026-09-27']
  },
  {
    name: '国庆节',
    date: '2026-10-01',
    days: 8,
    workDays: ['2026-09-27', '2026-10-10'],
    restDays: [
      '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
      '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08'
    ]
  }
]

// ==================== 工具函数 ====================

function daysBetween(date1: Date, date2: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000
  const utc1 = Date.UTC(date1.getFullYear(), date1.getMonth(), date1.getDate())
  const utc2 = Date.UTC(date2.getFullYear(), date2.getMonth(), date2.getDate())
  return Math.floor((utc2 - utc1) / msPerDay)
}

function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

// 注入节日主色到 Holiday 对象
function getAccent(name: string): string {
  return FESTIVAL_COLORS[name] || ''
}

// ==================== 节假日计算逻辑 ====================

const sortedHolidays = [...HOLIDAYS].sort((a, b) => a.date.localeCompare(b.date))

function getNextHoliday(): { holiday: Holiday; daysLeft: number } | null {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  for (const holiday of sortedHolidays) {
    const holidayDate = new Date(holiday.date)
    holidayDate.setHours(0, 0, 0, 0)
    const diff = daysBetween(today, holidayDate)
    if (diff >= 0) {
      return { holiday, daysLeft: diff }
    }
  }

  const nextYear = new Date(today)
  nextYear.setFullYear(nextYear.getFullYear() + 1)
  const newYearHoliday = HOLIDAYS.find(h => h.name === '元旦' && h.date.startsWith(String(nextYear.getFullYear())))
  if (newYearHoliday) {
    const holidayDate = new Date(newYearHoliday.date)
    holidayDate.setHours(0, 0, 0, 0)
    return { holiday: newYearHoliday, daysLeft: daysBetween(today, holidayDate) }
  }

  return null
}

function getYearHolidays(year: number): Holiday[] {
  return HOLIDAYS.filter(h => h.date.startsWith(String(year)))
}

function getRemainingWorkDays(): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const endOfYear = new Date(today.getFullYear(), 11, 31)
  let count = 0
  const current = new Date(today)

  while (current <= endOfYear) {
    const dateStr = formatDate(current)
    const isHoliday = HOLIDAYS.some(h => h.restDays?.includes(dateStr))
    const isWorkDayMakeup = HOLIDAYS.some(h => h.workDays?.includes(dateStr))

    if (!isHoliday && !isWorkDayMakeup && !isWeekend(current)) {
      count++
    }
    current.setDate(current.getDate() + 1)
  }

  return count
}

// ==================== 组件 ====================

export default defineComponent({
  name: 'HolidayCalculator',
  setup() {
    const { observeElements } = useScrollAnimation()

    const currentYear = new Date().getFullYear()
    const nextHoliday = ref<ReturnType<typeof getNextHoliday>>(null)
    const yearHolidays = computed(() => getYearHolidays(currentYear))
    const remainingWorkDays = ref(0)

    const daysLeft = computed(() => nextHoliday.value?.daysLeft ?? 0)
    const daysLeftText = computed(() => {
      const left = daysLeft.value
      if (left === 0) return '今天就是！'
      if (left === 1) return '还有 1 天'
      return `还有 ${left} 天`
    })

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

    onMounted(() => {
      nextHoliday.value = getNextHoliday()
      remainingWorkDays.value = getRemainingWorkDays()
      observeElements()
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
                    <span class="holiday-page__hero-countdown-unit">{daysLeftText.value.replace(/^还有\s*/, '').replace('今天就是！', '就是今天')}</span>
                  </div>
                  <div class="holiday-page__hero-meta">
                    <span class="holiday-page__hero-chip">假期共 {nextHoliday.value.holiday.days} 天</span>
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

          {/* 节假日列表 */}
          <section class="holiday-page__list" data-animate="fade-up" data-animate-delay="100">
            <h2 class="holiday-page__section-title">
              <span class="holiday-page__section-title-text">{currentYear} 年节假日一览</span>
              <span class="holiday-page__section-title-count">共 {yearHolidays.value.length} 个</span>
            </h2>
            <div class="holiday-page__list-grid">
              {(() => {
                const today = new Date()
                today.setHours(0, 0, 0, 0)
                return yearHolidays.value.map((holiday, index) => {
                  const holidayDate = new Date(holiday.date)
                  const month = holidayDate.getMonth() + 1
                  const day = holidayDate.getDate()
                  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][holidayDate.getDay()]
                  const accent = getAccent(holiday.name)
                  const cardStyle = accent ? { '--holiday-accent': accent } : {}
                  const animateDelay = String(100 + (index % 5) * 80)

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
                    class="holiday-page__card"
                    style={cardStyle}
                    data-animate="reveal-up-item"
                    data-animate-delay={animateDelay}
                  >
                    <div class="holiday-page__card-date">
                      <span class="holiday-page__card-month">{month}月</span>
                      <span class="holiday-page__card-day">{day}</span>
                    </div>
                    <div class="holiday-page__card-body">
                      <div>
                        <h3 class="holiday-page__card-name">{holiday.name}</h3>
                        <div class="holiday-page__card-weekday">{weekday}</div>
                      </div>
                      <div class="holiday-page__card-chips">
                        <span class="holiday-page__card-chip holiday-page__card-chip--rest">
                          放假 {holiday.days} 天
                        </span>
                        {holiday.workDays && holiday.workDays.length > 0 && (
                          <span class="holiday-page__card-chip holiday-page__card-chip--work">
                            补班 {holiday.workDays.length} 天
                          </span>
                        )}
                      </div>
                      <div class={distanceClass}>{distanceText}</div>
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
  title: '节假日计算 - Fight4Beauty',
  description: '计算距离节假日的天数，查看全年放假安排',
  keywords: ['节假日', '放假', '调休', 'Fight4Beauty'],
  icon: 'calendar',
  order: 50,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}
