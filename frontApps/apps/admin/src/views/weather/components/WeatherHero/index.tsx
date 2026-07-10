import { computed, defineComponent } from 'vue'
import WeatherIcon from '@/components/weather/WeatherIcon'
import { formatDateChinese, type DailyWeather } from '@/utils/weatherApi'
import './index.scss'

export default defineComponent({
  name: 'WeatherHero',
  props: {
    cityName: {
      type: String,
      required: true
    },
    today: {
      type: Object as () => DailyWeather | null,
      default: null
    },
    timezone: {
      type: String,
      default: ''
    }
  },
  setup(props) {
    const titleText = computed(() => {
      if (!props.today) return '未来 7 天城市天气趋势'
      return `${props.cityName} · ${props.today.description}`
    })

    return () => (
      <section class="weather-hero">
        <div class="weather-hero__backdrop" />
        <div class="weather-hero__content">
          <div class="weather-hero__copy" data-animate="fade-left" data-animate-delay="100">
            <div class="weather-hero__eyebrow">WEATHER FLOW</div>
            <h1 class="weather-hero__title">{titleText.value}</h1>
            <p class="weather-hero__subtitle">
              {props.today
                ? `${formatDateChinese(props.today.date)} · 最高 ${props.today.temperatureMax}° · 最低 ${props.today.temperatureMin}°`
                : '以更顺滑的节奏查看城市天气与分时变化'}
            </p>
            <div class="weather-hero__meta">
              <span class="weather-hero__meta-pill">全球覆盖</span>
              <span class="weather-hero__meta-pill">7 天预报</span>
              {props.timezone ? <span class="weather-hero__meta-pill">{props.timezone}</span> : null}
            </div>
          </div>
          <div class="weather-hero__visual" data-animate="fade-right" data-animate-delay="200">
            <div class="weather-hero__visual-card">
              <div class="weather-hero__visual-icon">
                <WeatherIcon type={props.today?.icon || 'partly-cloudy'} size={88} />
              </div>
              <div class="weather-hero__visual-temp">
                {props.today ? `${Math.round((props.today.temperatureMax + props.today.temperatureMin) / 2)}°` : '--'}
              </div>
              <div class="weather-hero__visual-desc">{props.today?.description || '等待天气数据'}</div>
            </div>
          </div>
        </div>
      </section>
    )
  }
})
