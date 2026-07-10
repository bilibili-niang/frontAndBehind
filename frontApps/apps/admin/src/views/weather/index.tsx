import { defineComponent, ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Button, Empty } from '@pkg/ui'
import WeatherIcon from '@/components/weather/WeatherIcon'
import {
  fetchWeatherForecast,
  formatDateChinese,
  CHINA_CITIES,
  DEFAULT_LOCATION,
  type DailyWeather,
  type WeatherResponse
} from '@/utils/weatherApi'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export default defineComponent({
  name: 'WeatherList',
  setup() {
    const router = useRouter()
    const loading = ref(true)
    const error = ref<string | null>(null)
    const weatherData = ref<WeatherResponse | null>(null)
    const selectedCity = ref(DEFAULT_LOCATION)
    const expandedDate = ref<string | null>(null)

    // 获取天气数据
    const loadWeather = async (latitude: number, longitude: number) => {
      loading.value = true
      error.value = null

      try {
        const data = await fetchWeatherForecast(latitude, longitude)
        weatherData.value = data
      } catch (e) {
        error.value = e instanceof Error ? e.message : '获取天气数据失败'
      } finally {
        loading.value = false
      }
    }

    // 切换城市
    const switchCity = (city: typeof CHINA_CITIES[0]) => {
      selectedCity.value = city
      loadWeather(city.latitude, city.longitude)
    }

    // 点击日期卡片
    const handleDateClick = (date: string) => {
      if (expandedDate.value === date) {
        expandedDate.value = null
      } else {
        expandedDate.value = date
      }
    }

    // 跳转到详情页
    const goToDetail = (date: string) => {
      if (!weatherData.value) return
      router.push({
        path: '/weather/detail',
        query: {
          date,
          city: selectedCity.value.name,
          lat: selectedCity.value.latitude,
          lng: selectedCity.value.longitude
        }
      })
    }

    // 重试加载
    const retry = () => {
      loadWeather(selectedCity.value.latitude, selectedCity.value.longitude)
    }

    // 获取当天的小时数据
    const getHourlyForDate = computed(() => {
      return (date: string) => {
        if (!weatherData.value) return []
        return weatherData.value.hourly
          .filter(h => h.time.startsWith(date))
          .slice(0, 8) // 只显示8个小时
      }
    })

    onMounted(() => {
      loadWeather(selectedCity.value.latitude, selectedCity.value.longitude)
    })

    return () => (
      <div class="weather-page">
        <div class="weather-page__header">
          <h1 class="weather-page__title">天气预报</h1>
          <p class="weather-page__subtitle">未来7天天气趋势</p>
        </div>

        {/* 城市选择 */}
        <div class="weather-page__cities">
          {CHINA_CITIES.map(city => (
            <Button
              key={city.name}
              type={selectedCity.value.name === city.name ? 'primary' : 'default'}
              size="small"
              onClick={() => switchCity(city)}
            >
              {city.name}
            </Button>
          ))}
        </div>

        {/* 加载状态 */}
        {loading.value && (
          <div class="weather-page__loading">
            <div class="loading-skeleton">
              <div class="skeleton-card" />
              <div class="skeleton-card" />
              <div class="skeleton-card" />
            </div>
          </div>
        )}

        {/* 错误状态 */}
        {!loading.value && error.value && (
          <div class="weather-page__error">
            <Empty description={error.value}>
              <Button type="primary" onClick={retry}>
                重新加载
              </Button>
            </Empty>
          </div>
        )}

        {/* 天气列表 */}
        {!loading.value && !error.value && weatherData.value && (
          <div class="weather-list">
            {weatherData.value.daily.map((day, index) => (
              <div
                key={day.date}
                class={`weather-card ${expandedDate.value === day.date ? 'weather-card--expanded' : ''}`}
                style={{ animationDelay: `${index * 80}ms` }}
                onClick={() => handleDateClick(day.date)}
              >
                <div class="weather-card__main">
                  <div class="weather-card__date">
                    <span class="weather-card__date-text">{formatDateChinese(day.date)}</span>
                  </div>

                  <div class="weather-card__icon">
                    <WeatherIcon type={day.icon} size={48} />
                  </div>

                  <div class="weather-card__temp">
                    <span class="weather-card__temp-range">
                      {day.temperatureMin}° ~ {day.temperatureMax}°
                    </span>
                  </div>

                  <div class="weather-card__desc">
                    <span>{day.description}</span>
                  </div>

                  <div class="weather-card__action">
                    <Button
                      type="link"
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation()
                        goToDetail(day.date)
                      }}
                    >
                      查看详情
                    </Button>
                  </div>
                </div>

                {/* 展开的小时预览 */}
                {expandedDate.value === day.date && (
                  <div class="weather-card__hourly-preview">
                    <div class="hourly-preview__list">
                      {getHourlyForDate.value(day.date).map(hour => (
                        <div key={hour.time} class="hourly-preview__item">
                          <span class="hourly-preview__time">
                            {new Date(hour.time).getHours()}:00
                          </span>
                          <WeatherIcon type={day.icon} size={20} animated={false} />
                          <span class="hourly-preview__temp">{hour.temperature}°</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '天气预报',
  icon: 'weather',
  order: 50,
  requiresAuth: false,
  hideInProd: true,
  purePage: true
}
