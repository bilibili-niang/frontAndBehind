import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import ThemeToggle from '@/components/themeToggle'
import ThemeColorPicker from '@/components/themeColorPicker'
import './index.scss'

/**
 * 工具页公共外壳（FR-A6）：purePage 页面无侧栏顶栏，
 * 返回工具箱 / 标题描述 / 主题切换由各工具页自带，统一走本组件。
 * 布局：880px 居中，移动端自适应（FR-A5/D3）。
 */
export default defineComponent({
  name: 'ToolPageShell',
  props: {
    title: { type: String, required: true },
    description: { type: String, default: '' },
    backTo: { type: String, default: '/tools' },
    backLabel: { type: String, default: '工具箱' }
  },
  setup(props, { slots }) {
    const router = useRouter()
    const goBack = () => {
      if (router.currentRoute.value.path === props.backTo) {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        router.push(props.backTo)
      }
    }
    return () => (
      <div class="tool-shell">
        <header class="tool-shell__header">
          <button class="tool-shell__back" onClick={goBack} aria-label={`返回${props.backLabel}`}>
            ← {props.backLabel}
          </button>
          <div class="tool-shell__actions">
            <ThemeToggle />
            <ThemeColorPicker />
          </div>
        </header>
        <div class="tool-shell__headings">
          <h1 class="tool-shell__title">{props.title}</h1>
          {props.description ? <p class="tool-shell__description">{props.description}</p> : null}
        </div>
        <main class="tool-shell__body">{slots.default?.()}</main>
      </div>
    )
  }
})
