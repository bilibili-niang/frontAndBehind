import { defineComponent, ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button, Empty } from '@pkg/ui'
import WeatherIcon from '@/components/weather/WeatherIcon'
import {
  fetchWeatherForecast,
  formatDateChinese,
  formatHourlyTime,
  getHourlyByDate,
  CHINA_CITIES,
  DEFAULT_LOCATION,
  type DailyWeather,
  type HourlyWeather,
  type WeatherResponse
} from '@/utils/weatherApi'
import type { RouteMeta } from '@/router/routeMeta'
import './detail.scss'

export default defineComponent({
  name: 'WeatherDetail',
  setup() {
    const route = useRoute()
    const router = useRouter()

    const loading = ref(true)
    const error = ref<string | null>(null)
    const weatherData = ref<WeatherResponse | null>(null)
    const selectedDay = ref<DailyWeather | null>(null)

    // 从路由参数获取信息
    const date = computed(() => route.query.date as string || '')
    const cityName = computed(() => route.query.city as string || DEFAULT_LOCATION.name)

    // 获取天气数据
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

        // 找到选中的日期
        selectedDay.value = data.daily.find(d => d.date === date.value) || null
      } catch (e) {
        error.value = e instanceof Error ? e.message : '获取天气数据失败'
      } finally {
        loading.value = false
      }
    }

    // 获取当天的小时数据
    const hourlyData = computed<HourlyWeather[]>(() => {
      if (!weatherData.value || !date.value) return []
      return getHourlyByDate(weatherData.value.hourly, date.value)
    })

    // 返回列表页
    const goBack = () => {
      router.push('/weather')
    }

    // 重试加载
    const retry = () => {
      loadWeather()
    }

    onMounted(() => {
      loadWeather()
    })

    return () => (
      <div class="weather-detail">
        {/* 顶部导航 */}
        <div class="weather-detail__nav">
          <Button type="link" onClick={goBack}>
            ← 返回天气列表
          </Button>
        </div>

        {/* 加载状态 */}
        {loading.value && (
          <div class="weather-detail__loading">
            <div class="loading-spinner" />
            <p>加载中...</p>
          </div>
        )}

        {/* 错误状态 */}
        {!loading.value && error.value && (
          <div class="weather-detail__error">
            <Empty description={error.value}>
              <Button type="primary" onClick={retry}>
                重新加载
              </Button>
            </Empty>
          </div>
        )}

        {/* 详情内容 */}
        {!loading.value && !error.value && selectedDay.value && (
          <div class="weather-detail__content">
            {/* 日期头部 */}
            <div class="detail-header">
              <div class="detail-header__icon">
                <WeatherIcon type={selectedDay.value.icon} size={64} />
              </div>
              <div class="detail-header__info">
                <h1 class="detail-header__date">{formatDateChinese(date.value)}</h1>
                <p class="detail-header__city">{cityName.value}</p>
                <p class="detail-header__description">{selectedDay.value.description}</p>
              </div>
              <div class="detail-header__temp">
                <span class="detail-header__temp-range">
                  {selectedDay.value.temperatureMin}° ~ {selectedDay.value.temperatureMax}°
                </span>
              </div>
            </div>

            {/* 24小时详情 */}
            <div class="hourly-section">
              <h2 class="hourly-section__title">24小时天气</h2>

              <div class="hourly-section__chart">
                {/* 温度曲线图 */}
                <div class="chart-container">
                  <div class="chart-y-axis">
                    <span>{Math.max(...hourlyData.value.map(h => h.temperature))}°</span>
                    <span>{Math.round((Math.max(...hourlyData.value.map(h => h.temperature)) + Math.min(...hourlyData.value.map(h => h.temperature))) / 2)}°</span>
                    <span>{Math.min(...hourlyData.value.map(h => h.temperature))}°</span>
                  </div>
                  <div class="chart-bars">
                    {hourlyData.value.map((hour, index) => {
                      const temps = hourlyData.value.map(h => h.temperature)
                      const maxTemp = Math.max(...temps)
                      const minTemp = Math.min(...temps)
                      const range = maxTemp - minTemp || 1
                      const height = ((hour.temperature - minTemp) / range) * 100

                      return (
                        <div
                          key={hour.time}
                          class="chart-bar"
                          style={{ animationDelay: `${index * 50}ms` }}
                        >
                          <div class="chart-bar__value">{hour.temperature}°</div>
                          <div
                            class="chart-bar__fill"
                            style={{
                              height: `${Math.max(height, 10)}%`,
                              background: `linear-gradient(180deg, #60a5fa, #3b82f6)`
                            }}
                          />
                          <div class="chart-bar__time">{formatHourlyTime(hour.time)}</div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* 小时详情列表 */}
              <div class="hourly-section__list">
                {hourlyData.value.map((hour, index) => (
                  <div
                    key={hour.time}
                    class="hourly-item"
                    style={{ animationDelay: `${index * 60}ms` }}
                  >
                    <div class="hourly-item__time">
                      <span class="hourly-item__time-value">{formatHourlyTime(hour.time)}</span>
                    </div>
                    <div class="hourly-item__icon">
                      <WeatherIcon type={selectedDay.value?.icon || 'unknown'} size={24} animated={false} />
                    </div>
                    <div class="hourly-item__temp">
                      <span class="hourly-item__temp-value">{hour.temperature}°</span>
                    </div>
                    <div class="hourly-item__precip">
                      <span class="hourly-item__precip-value">
                        💧 {hour.precipitationProbability}%
                      </span>
                    </div>
                    <div class="hourly-item__wind">
                      <span class="hourly-item__wind-value">
                        🌬️ {hour.windSpeed} km/h
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '天气详情',
  icon: 'weather-detail',
  order: 51,
  requiresAuth: false,
  hideInProd: true,
  hideInMenu: true,
  purePage: true
}
