import { defineComponent } from 'vue'
import { Icon } from '@pkg/ui'
import './AdvantagesSection.scss'

interface AdvantageItem {
  icon: string
  title: string
  description: string
}

const advantages: AdvantageItem[] = [
  {
    icon: 'trend-two',
    title: '极简操作流程',
    description: '三步完成简历制作：选择模板 → 编辑内容 → 导出下载，无需任何设计基础，轻松上手'
  },
  {
    icon: 'lock',
    title: '数据安全保障',
    description: '所有数据本地加密存储，隐私数据完全自主可控，支持手动删除所有数据'
  }
]

export default defineComponent({
  name: 'AdvantagesSection',
  setup() {
    return () => (
      <section class="advantages-section">
        <div class="advantages-section__inner">
          <div class="advantages-section__header" data-animate="fade-up">
            <h2 class="advantages-section__title">为什么选择我们</h2>
          </div>
          <div class="advantages-section__grid">
            {advantages.map((item, index) => (
              <div 
                class="advantage-card" 
                key={item.title}
                data-animate="fade-up"
                data-animate-delay={`${(index + 1) * 150}`}
              >
                <div class="advantage-card__icon-wrap">
                  <Icon name={item.icon as any} class="advantage-card__icon" />
                </div>
                <div class="advantage-card__content">
                  <h3 class="advantage-card__title">{item.title}</h3>
                  <p class="advantage-card__desc">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    )
  }
})
