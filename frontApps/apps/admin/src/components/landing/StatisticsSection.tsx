import { defineComponent } from 'vue'
import './StatisticsSection.scss'

interface StatItem {
  value: string
  label: string
}

const stats: StatItem[] = [
  { value: '10,000+', label: '注册用户' },
  { value: '50,000+', label: '简历总数' },
  { value: '1,000+', label: '模板数量' }
]

export default defineComponent({
  name: 'StatisticsSection',
  setup() {
    return () => (
      <section class="statistics-section">
        <div class="statistics-section__inner">
          {stats.map((item, index) => (
            <div 
              class="stat-item" 
              key={item.label}
              data-animate="scale-in"
              data-animate-delay={`${index * 150}`}
            >
              <div class="stat-item__value">{item.value}</div>
              <div class="stat-item__label">{item.label}</div>
            </div>
          ))}
        </div>
      </section>
    )
  }
})
