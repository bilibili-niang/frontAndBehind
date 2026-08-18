import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useLoginGuard } from '@pkg/core'
import { jumpCreateResume, jumpTemplate } from '@/router/jump'
import './TemplatesSection.scss'

interface TemplateItem {
  name: string
  scene: string
  // 模板色调索引(1~4),用于 SCSS 区分 4 种渐变;具体色值由 --ice-color-* 控制
  tone: 1 | 2 | 3 | 4
}

const templates: TemplateItem[] = [
  { name: '经典商务款', scene: '传统行业、管理岗位', tone: 1 },
  { name: '简约时尚款', scene: '互联网、科技公司', tone: 2 },
  { name: '创意设计款', scene: '设计、创意类岗位', tone: 3 },
  { name: '技术大牛款', scene: '程序员、技术工程师', tone: 4 }
]

export default defineComponent({
  name: 'TemplatesSection',
  setup() {
    const { requireLogin } = useLoginGuard()

    return () => (
      <section class="templates-section" id="templates">
        <div class="templates-section__inner">
          <div class="templates-section__header" data-animate="fade-up">
            <h2 class="templates-section__title">精选简历模板</h2>
            <p class="templates-section__desc">多种风格模板，一键应用，快速生成专业简历</p>
          </div>
          <div class="templates-section__grid">
            {templates.map((tpl, index) => (
              <div
                class="template-card"
                key={tpl.name}
                data-animate="fade-up"
                data-animate-delay={`${(index + 1) * 100}`}
              >
                <div class={`template-card__preview template-card__preview--${tpl.tone}`}>
                  <span class="template-card__preview-text">{tpl.name}</span>
                </div>
                <div class="template-card__info">
                  <h3 class="template-card__name">{tpl.name}</h3>
                  <p class="template-card__scene">{tpl.scene}</p>
                  <Button
                    type="primary"
                    size="small"
                    variant="outlined"
                    onClick={() => requireLogin(() => jumpCreateResume())}
                  >
                    使用此模板
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div class="templates-section__more" data-animate="fade-up" data-animate-delay="500">
            <Button variant="text" onClick={() => requireLogin(() => jumpTemplate())}>
              查看更多模板 →
            </Button>
          </div>
        </div>
      </section>
    )
  }
})
