import { defineComponent } from 'vue'
import WeatherIcon from '@/components/weather/WeatherIcon'
import { formatHourlyTime, getWeatherInfo, type HourlyWeather } from '@/utils/weatherApi'
import './index.scss'

export default defineComponent({
  name: 'HourlyPreview',
  props: {
    hours: {
      type: Array as () => HourlyWeather[],
      required: true
    }
  },
  setup(props) {
    return () => (
      <div class="hourly-preview-panel">
        <div class="hourly-preview-panel__header">
          <span class="hourly-preview-panel__title">分时预览</span>
          <span class="hourly-preview-panel__hint">温度、降水与风速趋势</span>
        </div>
        <div class="hourly-preview-panel__list">
          {props.hours.map((hour) => {
            const weatherInfo = getWeatherInfo(hour.weatherCode)
            return (
              <div key={hour.time} class="hourly-preview-panel__item">
                <span class="hourly-preview-panel__time">{formatHourlyTime(hour.time)}</span>
                <WeatherIcon type={weatherInfo.icon} size={18} animated={false} />
                <span class="hourly-preview-panel__temp">{hour.temperature}°</span>
                <span class="hourly-preview-panel__extra">降水 {hour.precipitationProbability}%</span>
              </div>
            )
          })}
        </div>
      </div>
    )
  }
})
