import { defineComponent } from 'vue'
import { Icon } from '@pkg/ui'
import './FeaturesSection.scss'

interface FeatureItem {
  icon: string
  title: string
  description: string
}

const features: FeatureItem[] = [
  {
    icon: 'notebook-and-pen',
    title: '拖拽式编辑器',
    description: '轻松拖拽组件，快速构建专业简历，无需任何设计基础'
  },
  {
    icon: 'platte',
    title: '丰富模板库',
    description: '多种行业模板持续更新，满足不同求职场景需求'
  },
  {
    icon: 'download',
    title: '一键导出',
    description: '支持 PDF、Word、图片等多种格式导出'
  },
  {
    icon: 'lock',
    title: '数据安全',
    description: '本地加密存储，隐私数据完全自主可控'
  }
]

export default defineComponent({
  name: 'FeaturesSection',
  setup() {
    return () => (
      <section class="features-section" id="features">
        <div class="features-section__inner">
          <div class="features-section__header" data-animate="fade-up">
            <h2 class="features-section__title">强大的功能特性</h2>
            <p class="features-section__desc">从创建到导出，全流程覆盖，让简历制作变得简单高效</p>
          </div>
          <div class="features-section__grid">
            {features.map((item, index) => (
              <div
                class="feature-card"
                key={item.title}
                data-animate="fade-up"
                data-animate-delay={`${(index + 1) * 100}`}
              >
                <div class="feature-card__surface">
                  <div class="feature-card__icon-wrap">
                    <Icon name={item.icon as any} class="feature-card__icon" />
                  </div>
                  <h3 class="feature-card__title">{item.title}</h3>
                  <p class="feature-card__desc">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    )
  }
})
