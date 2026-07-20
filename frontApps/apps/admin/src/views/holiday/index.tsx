import { computed, defineComponent, onMounted, ref } from 'vue'
import { Button, Empty } from '@pkg/ui'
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
}

// 2025-2026 年中国法定节假日（手动维护，每年更新）
const HOLIDAYS: Holiday[] = [
  // 2025年
  {
    name: '元旦',
    date: '2025-01-01',
    days: 1
  },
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
  {
    name: '元旦',
    date: '2026-01-01',
    days: 1
  },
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

/**
 * 计算两个日期之间的天数差（date2 - date1）
 */
function daysBetween(date1: Date, date2: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000
  const utc1 = Date.UTC(date1.getFullYear(), date1.getMonth(), date1.getDate())
  const utc2 = Date.UTC(date2.getFullYear(), date2.getMonth(), date2.getDate())
  return Math.floor((utc2 - utc1) / msPerDay)
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 判断今天是否为周末
 */
function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

/**
 * 判断是否为工作日（排除周末和调休补班日）
 */
function isWorkDay(date: Date, holiday: Holiday): boolean {
  const dateStr = formatDate(date)
  // 如果在补班列表中，是工作日
  if (holiday.workDays?.includes(dateStr)) return true
  // 如果在休息列表中，不是工作日
  if (holiday.restDays?.includes(dateStr)) return false
  // 否则看是否为周末
  return !isWeekend(date)
}

// ==================== 节假日计算逻辑 ====================

// 排序节假日（按日期）
const sortedHolidays = [...HOLIDAYS].sort((a, b) => a.date.localeCompare(b.date))

/**
 * 获取下一个节假日（从今天往后找）
 */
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

  // 如果今年的都过了，返回明年的第一个
  const nextYear = new Date(today)
  nextYear.setFullYear(nextYear.getFullYear() + 1)
  const nextYearStr = `${nextYear.getFullYear()}-01-01`
  const newYearHoliday = HOLIDAYS.find(h => h.name === '元旦' && h.date.startsWith(String(nextYear.getFullYear())))
  if (newYearHoliday) {
    const holidayDate = new Date(newYearHoliday.date)
    holidayDate.setHours(0, 0, 0, 0)
    return { holiday: newYearHoliday, daysLeft: daysBetween(today, holidayDate) }
  }

  return null
}

/**
 * 获取本年所有节假日（包含已过完的）
 */
function getYearHolidays(year: number): Holiday[] {
  return HOLIDAYS.filter(h => h.date.startsWith(String(year)))
}

/**
 * 获取剩余工作日天数（排除周末和节假日）
 */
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

    // 当前年份
    const currentYear = new Date().getFullYear()

    // 下一个节假日
    const nextHoliday = ref<ReturnType<typeof getNextHoliday>>(null)

    // 今年节假日列表
    const yearHolidays = computed(() => getYearHolidays(currentYear))

    // 剩余工作日
    const remainingWorkDays = ref(0)

    // 距离下一个节假日的剩余天数
    const daysLeft = computed(() => nextHoliday.value?.daysLeft ?? 0)

    // 格式化剩余天数为描述
    const daysLeftText = computed(() => {
      const left = daysLeft.value
      if (left === 0) return '今天就是！'
      if (left === 1) return '还有 1 天'
      return `还有 ${left} 天`
    })

    // 今天是周末
    const todayIsWeekend = computed(() => isWeekend(new Date()))

    // 今天是否在假期中
    const todayInHoliday = computed(() => {
      const todayStr = formatDate(new Date())
      return HOLIDAYS.find(h => h.restDays?.includes(todayStr))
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
          <section class="holiday-page__hero" data-animate="fade-up">
            <div class="holiday-page__hero-card">
              {nextHoliday.value ? (
                <>
                  <div class="holiday-page__hero-label">距离下一个节假日</div>
                  <div class="holiday-page__hero-holiday">{nextHoliday.value.holiday.name}</div>
                  <div class="holiday-page__hero-days-left">{daysLeftText.value}</div>
                  <div class="holiday-page__hero-detail">
                    假期共 {nextHoliday.value.holiday.days} 天
                  </div>
                </>
              ) : (
                <Empty description="暂无节假日数据" />
              )}
            </div>

            <div class="holiday-page__stat-card">
              <div class="holiday-page__stat-label">本年剩余工作日</div>
              <div class="holiday-page__stat-value">{remainingWorkDays.value} 天</div>
            </div>

            {todayInHoliday.value && (
              <div class="holiday-page__holiday-badge">
                今天正在休假中
              </div>
            )}
          </section>

          {/* 节假日列表 */}
          <section class="holiday-page__list" data-animate="fade-up" data-animate-delay="100">
            <h2 class="holiday-page__section-title">{currentYear} 年节假日一览</h2>
            <div class="holiday-page__list-grid">
              {yearHolidays.value.map((holiday) => {
                const holidayDate = new Date(holiday.date)
                const month = holidayDate.getMonth() + 1
                const day = holidayDate.getDate()
                const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][holidayDate.getDay()]

                return (
                  <div key={holiday.name} class="holiday-page__card">
                    <div class="holiday-page__card-date">
                      <span class="holiday-page__card-month">{month}月{day}日</span>
                      <span class="holiday-page__card-weekday">{weekday}</span>
                    </div>
                    <div class="holiday-page__card-name">{holiday.name}</div>
                    <div class="holiday-page__card-days">放假 {holiday.days} 天</div>
                    {holiday.workDays && holiday.workDays.length > 0 && (
                      <div class="holiday-page__card-work">
                        补班 {holiday.workDays.length} 天
                      </div>
                    )}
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
