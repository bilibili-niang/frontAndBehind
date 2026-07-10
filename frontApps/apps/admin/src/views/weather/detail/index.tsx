import { computed, defineComponent, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button, Empty } from '@pkg/ui'
import { useScrollAnimation } from '@/composables/useScrollAnimation'
import WeatherIcon from '@/components/weather/WeatherIcon'
import {
  DEFAULT_LOCATION,
  fetchWeatherForecast,
  formatDateChinese,
  formatHourlyTime,
  getHourlyByDate,
  getWeatherInfo,
  type DailyWeather,
  type HourlyWeather,
  type WeatherResponse
} from '@/utils/weatherApi'
import type { RouteMeta } from '@/router/routeMeta'
import '@/styles/scroll-animations.scss'
import '../detail.scss'

export default defineComponent({
  name: 'WeatherDetailPage',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const loading = ref(true)
    const error = ref<string | null>(null)
    const weatherData = ref<WeatherResponse | null>(null)
    const selectedDay = ref<DailyWeather | null>(null)
    const { observeElements } = useScrollAnimation()

    const date = computed(() => (route.query.date as string) || '')
    const cityName = computed(() => (route.query.city as string) || DEFAULT_LOCATION.name)

    const loadWeather = async () => {
      if (!date.value) {
        error.value = '缺少日期参数'
        loading.value = false
        return
      }

      const lat = Number(route.query.lat) || DEFAULT_LOCATION.latitude
      const lng = Number(route.query.lng) || DEFAULT_LOCATION.longitude

      loading.value = true
      error.value = null

      try {
        const data = await fetchWeatherForecast(lat, lng)
        weatherData.value = data
        selectedDay.value = data.daily.find((item) => item.date === date.value) || null
      } catch (e) {
        error.value = e instanceof Error ? e.message : '获取天气数据失败'
      } finally {
        loading.value = false
        nextTick(() => {
          observeElements()
        })
      }
    }

    const hourlyData = computed<HourlyWeather[]>(() => {
      if (!weatherData.value || !date.value) return []
      return getHourlyByDate(weatherData.value.hourly, date.value)
    })

    const maxTemp = computed(() => Math.max(...hourlyData.value.map((item) => item.temperature), 0))
    const minTemp = computed(() => Math.min(...hourlyData.value.map((item) => item.temperature), 0))

    const getTemperatureLevel = (temperature: number) => {
      if (temperature <= 5) {
        return {
          label: '寒冷',
          color: '#38bdf8',
          gradient: 'linear-gradient(180deg, #7dd3fc 0%, #0ea5e9 100%)'
        }
      }
      if (temperature <= 15) {
        return {
          label: '偏凉',
          color: '#22c55e',
          gradient: 'linear-gradient(180deg, #86efac 0%, #22c55e 100%)'
        }
      }
      if (temperature <= 26) {
        return {
          label: '舒适',
          color: '#facc15',
          gradient: 'linear-gradient(180deg, #fde68a 0%, #facc15 100%)'
        }
      }
      if (temperature <= 32) {
        return {
          label: '偏热',
          color: '#fb923c',
          gradient: 'linear-gradient(180deg, #fdba74 0%, #f97316 100%)'
        }
      }
      return {
        label: '炎热',
        color: '#ef4444',
        gradient: 'linear-gradient(180deg, #f87171 0%, #dc2626 100%)'
      }
    }

    const goBack = () => {
      router.push('/weather')
    }

    onMounted(() => {
      loadWeather()
    })

    return () => (
      <div class="weather-detail-page">
        <div class="weather-detail-page__shell">
          <div class="weather-detail-page__nav" data-animate="fade-up" data-animate-delay="100">
            <Button type="link" onClick={goBack}>
              返回天气列表
            </Button>
          </div>

          {loading.value ? (
            <div class="weather-detail-page__loading">
              <div class="weather-detail-page__spinner" />
              <p>正在整理这一天的天气节奏...</p>
            </div>
          ) : null}

          {!loading.value && error.value ? (
            <div class="weather-detail-page__error">
              <Empty description={error.value}>
                <Button type="primary" onClick={loadWeather}>
                  重新加载
                </Button>
              </Empty>
            </div>
          ) : null}

          {!loading.value && !error.value && selectedDay.value ? (
            <div class="weather-detail-page__content">
              <section class="weather-detail-hero" data-animate="fade-up" data-animate-delay="120">
                <div class="weather-detail-hero__main">
                  <div class="weather-detail-hero__icon">
                    <WeatherIcon type={selectedDay.value.icon} size={76} />
                  </div>
                  <div class="weather-detail-hero__copy">
                    <div class="weather-detail-hero__eyebrow">DETAIL WEATHER</div>
                    <h1 class="weather-detail-hero__title">{formatDateChinese(date.value)}</h1>
                    <p class="weather-detail-hero__subtitle">{cityName.value} · {selectedDay.value.description}</p>
                  </div>
                </div>
                <div class="weather-detail-hero__temp">
                  <span class="weather-detail-hero__temp-main">{selectedDay.value.temperatureMax}°</span>
                  <span class="weather-detail-hero__temp-sub">最低 {selectedDay.value.temperatureMin}°</span>
                </div>
              </section>

              <section class="weather-detail-grid" data-animate="fade-up" data-animate-delay="180">
                <div class="weather-detail-card weather-detail-card--chart">
                  <div class="weather-detail-card__header">
                    <h2>24 小时温度曲线</h2>
                    <span>从清晨到夜晚的变化</span>
                  </div>
                  <div class="weather-temperature-legend">
                    <span class="weather-temperature-legend__item weather-temperature-legend__item--cold">寒冷</span>
                    <span class="weather-temperature-legend__item weather-temperature-legend__item--cool">偏凉</span>
                    <span class="weather-temperature-legend__item weather-temperature-legend__item--mild">舒适</span>
                    <span class="weather-temperature-legend__item weather-temperature-legend__item--warm">偏热</span>
                    <span class="weather-temperature-legend__item weather-temperature-legend__item--hot">炎热</span>
                  </div>
                  <div class="weather-hour-chart">
                    {hourlyData.value.map((hour, index) => {
                      const range = Math.max(maxTemp.value - minTemp.value, 1)
                      const height = Math.max(((hour.temperature - minTemp.value) / range) * 100, 10)
                      const level = getTemperatureLevel(hour.temperature)
                      return (
                        <div key={hour.time} class="weather-hour-chart__item" style={{ animationDelay: `${index * 40}ms` }}>
                          <span class="weather-hour-chart__value" style={{ color: level.color }}>{hour.temperature}°</span>
                          <div class="weather-hour-chart__bar-wrap">
                            <div class="weather-hour-chart__bar" style={{ height: `${height}%`, background: level.gradient }} />
                          </div>
                          <span class="weather-hour-chart__time">{formatHourlyTime(hour.time)}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div class="weather-detail-card weather-detail-card--metrics">
                  <div class="weather-detail-card__header">
                    <h2>重点指标</h2>
                    <span>帮助快速判断出行节奏</span>
                  </div>
                  <div class="weather-metrics">
                    <div class="weather-metrics__item">
                      <span class="weather-metrics__label">最高温</span>
                      <strong class="weather-metrics__value">{selectedDay.value.temperatureMax}°</strong>
                    </div>
                    <div class="weather-metrics__item">
                      <span class="weather-metrics__label">最低温</span>
                      <strong class="weather-metrics__value">{selectedDay.value.temperatureMin}°</strong>
                    </div>
                    <div class="weather-metrics__item">
                      <span class="weather-metrics__label">峰值降水概率</span>
                      <strong class="weather-metrics__value">{Math.max(...hourlyData.value.map((item) => item.precipitationProbability), 0)}%</strong>
                    </div>
                    <div class="weather-metrics__item">
                      <span class="weather-metrics__label">峰值风速</span>
                      <strong class="weather-metrics__value">{Math.max(...hourlyData.value.map((item) => item.windSpeed), 0)} km/h</strong>
                    </div>
                  </div>
                </div>
              </section>

              <section class="weather-detail-timeline" data-animate="fade-up" data-animate-delay="240">
                <div class="weather-detail-card__header weather-detail-card__header--timeline">
                  <h2>分时气象详情</h2>
                  <span>温度、天气状态、降水概率、风速</span>
                </div>
                <div class="weather-detail-timeline__list">
                  {hourlyData.value.map((hour, index) => {
                    const info = getWeatherInfo(hour.weatherCode)
                    const level = getTemperatureLevel(hour.temperature)
                    return (
                      <div class="weather-detail-timeline__item" key={hour.time} style={{ animationDelay: `${index * 36}ms` }}>
                        <div class="weather-detail-timeline__time">{formatHourlyTime(hour.time)}</div>
                        <div class="weather-detail-timeline__weather">
                          <WeatherIcon type={info.icon} size={22} animated={false} />
                          <span>{info.description}</span>
                        </div>
                        <div class="weather-detail-timeline__metric" style={{ color: level.color }}>
                          {hour.temperature}° · {level.label}
                        </div>
                        <div class="weather-detail-timeline__metric">降水 {hour.precipitationProbability}%</div>
                        <div class="weather-detail-timeline__metric">风速 {hour.windSpeed} km/h</div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '城市天气详情 - Fight4Beauty',
  description: '查看指定城市的详细天气信息，包括逐小时预报、7日天气趋势、生活指数等。',
  keywords: ['天气详情', '逐小时预报', '7日天气', '生活指数', 'Fight4Beauty'],
  icon: 'trend-two',
  order: 51,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}
