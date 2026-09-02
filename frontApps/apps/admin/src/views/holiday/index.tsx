import { computed, defineComponent, onMounted, onUnmounted, ref } from 'vue'
import { Empty, InputNumber, TimePicker, message } from '@pkg/ui'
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

interface HolidayStory {
  summary: string
  content: string
}

interface WorkSchedule {
  startTime: string
  endTime: string
  payDay: number
}

interface CountdownTarget {
  target: Date
  status: string
  targetLabel: string
}

const DEFAULT_WORK_SCHEDULE: WorkSchedule = {
  startTime: '09:00',
  endTime: '18:00',
  payDay: 10
}
const WORK_SCHEDULE_STORAGE_KEY = 'holiday-page:work-schedule'
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const HOLIDAY_STORIES: Record<string, HolidayStory> = {
  元旦: {
    summary: '新年的第一天，寄托着辞旧迎新的愿望。',
    content: '“元旦”意为一年之始。中国古代曾以不同历法的岁首为元旦，辛亥革命后逐渐将公历一月一日定为元旦。如今人们用新年祝福、家庭团聚和新的计划，为一年写下开篇。'
  },
  春节: {
    summary: '从年兽传说到守岁团圆，春节是最隆重的传统节日。',
    content: '春节源自上古岁首祈年祭祀，经过长期演变形成贴春联、放鞭炮、拜年、守岁等习俗。“年”的传说讲的是人们用红色、火光和响声驱赶凶猛的年兽，后来这些习俗都变成了迎祥纳福的象征。'
  },
  清明节: {
    summary: '清明既是踏青时节，也是慎终追远的日子。',
    content: '清明节由古代寒食节、上巳节等节俗融合而来。相传晋文公悼念介子推，形成了寒食禁火的故事；唐宋以后，扫墓祭祖与春日踏青逐渐成为清明最重要的两种文化表达。'
  },
  劳动节: {
    summary: '五月的节日，向每一份认真工作与创造致意。',
    content: '五一国际劳动节源于十九世纪工人争取合理劳动时间的运动。1889年，第二国际在巴黎通过决议，将五月一日定为国际劳动者的节日，后来成为全世界劳动者共同的纪念日。'
  },
  端午节: {
    summary: '艾草、粽香与龙舟，构成了端午的夏日记忆。',
    content: '端午节有驱瘟避邪、祈求安康的古老内涵。民间最广为流传的故事是屈原投江后，人们划船寻找并投粽子保护他的遗体，于是形成了赛龙舟、包粽子、佩香囊等习俗。'
  },
  中秋节: {
    summary: '月圆之夜，人们借一轮明月寄托思念。',
    content: '中秋节起源于古代秋夕祭月，唐宋以后逐渐成为赏月、团圆的节日。嫦娥奔月的神话、月饼和桂花酒等意象，让中秋一直保留着浪漫而温柔的文化气质。'
  },
  国庆节: {
    summary: '举国同庆的日子，也是一段共同记忆的坐标。',
    content: '1949年10月1日，中华人民共和国中央人民政府成立并举行开国大典。后来每年十月一日成为国庆节，人们通过升旗、庆典、旅行和团聚，共同庆祝国家的发展与繁荣。'
  }
}

function getHolidayStory(name: string): HolidayStory {
  return HOLIDAY_STORIES[name] || {
    summary: '一个与季节、民俗和生活相伴的传统节日。',
    content: '这一天承载着人们对团聚、安康与美好生活的祝愿。不同地区会发展出各具特色的庆祝方式，也让节日文化在日常生活中持续流传。'
  }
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

const FESTIVAL_ACCENT_CLASSES: Record<string, string> = {
  元旦: 'holiday-page__card--accent-danger',
  春节: 'holiday-page__card--accent-danger',
  元宵节: 'holiday-page__card--accent-warning',
  清明节: 'holiday-page__card--accent-success',
  劳动节: 'holiday-page__card--accent-teal',
  端午节: 'holiday-page__card--accent-success',
  七夕节: 'holiday-page__card--accent-pink',
  中秋节: 'holiday-page__card--accent-warning',
  重阳节: 'holiday-page__card--accent-orange',
  国庆节: 'holiday-page__card--accent-danger',
  中秋: 'holiday-page__card--accent-warning',
  国庆: 'holiday-page__card--accent-danger'
}

function getAccentClass(name: string): string {
  return FESTIVAL_ACCENT_CLASSES[name] || 'holiday-page__card--accent-primary'
}

function readWorkSchedule(): WorkSchedule {
  try {
    const raw = localStorage.getItem(WORK_SCHEDULE_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_WORK_SCHEDULE }
    const parsed = JSON.parse(raw) as Partial<WorkSchedule>
    const startTime = TIME_PATTERN.test(parsed.startTime || '') ? parsed.startTime! : DEFAULT_WORK_SCHEDULE.startTime
    const endTime = TIME_PATTERN.test(parsed.endTime || '') ? parsed.endTime! : DEFAULT_WORK_SCHEDULE.endTime
    const payDay = Math.min(28, Math.max(1, Number(parsed.payDay) || DEFAULT_WORK_SCHEDULE.payDay))
    return timeToMinutes(startTime) < timeToMinutes(endTime)
      ? { startTime, endTime, payDay }
      : { ...DEFAULT_WORK_SCHEDULE }
  } catch {
    return { ...DEFAULT_WORK_SCHEDULE }
  }
}

function persistWorkSchedule(schedule: WorkSchedule): boolean {
  try {
    localStorage.setItem(WORK_SCHEDULE_STORAGE_KEY, JSON.stringify(schedule))
    return true
  } catch {
    return false
  }
}

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function formatCountdown(seconds: number): string {
  const safeSeconds = Math.max(0, seconds)
  const days = Math.floor(safeSeconds / 86400)
  const hours = Math.floor((safeSeconds % 86400) / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const remainingSeconds = safeSeconds % 60
  return `${days > 0 ? `${days}天 ` : ''}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

function getWorkdayTarget(now: Date, schedule: WorkSchedule): CountdownTarget {
  const startMinutes = timeToMinutes(schedule.startTime)
  const endMinutes = timeToMinutes(schedule.endTime)
  const todayMinutes = now.getHours() * 60 + now.getMinutes()
  const targetDay = new Date(now)
  let status = '距离下班'
  if (isWeekend(now) || todayMinutes >= endMinutes) {
    targetDay.setDate(targetDay.getDate() + 1)
    while (isWeekend(targetDay)) targetDay.setDate(targetDay.getDate() + 1)
    status = '下个工作日下班'
  } else if (todayMinutes < startMinutes) {
    status = '今日上班前'
  }
  const [hours, minutes] = schedule.endTime.split(':').map(Number)
  targetDay.setHours(hours, minutes, 0, 0)
  return { target: targetDay, status, targetLabel: formatDate(targetDay) }
}

function getPaydayTarget(now: Date, payDay: number): CountdownTarget {
  const target = new Date(now.getFullYear(), now.getMonth(), payDay, 18, 0, 0, 0)
  if (target <= now) target.setMonth(target.getMonth() + 1)
  return { target, status: '距离发薪', targetLabel: formatDate(target) }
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
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const nextHoliday = ref<ReturnType<typeof getNextHoliday>>(null)
    const yearHolidays = computed(() => getYearHolidays(currentYear))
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
              <span class="holiday-page__section-title-text">{currentYear} 年节假日一览</span>
              <span class="holiday-page__section-title-count">共 {yearHolidays.value.length} 个</span>
            </h2>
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
