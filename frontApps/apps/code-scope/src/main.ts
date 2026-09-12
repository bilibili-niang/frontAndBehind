import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { ConfigProvider } from '@pkg/ui'
import { defineComponent, h } from 'vue'
import App from './App.vue'
// 全局令牌与 ice- 前缀基础样式（admin 同款接入姿势，技术调查 §3.2）
import '@pkg/styles'

/**
 * CsApp：CodeScope 根组件。复刻 BaseApp 的最小必需行为（ice- 前缀注入），
 * 不依赖 @pkg/core（其为后台 CRUD 体系）——阶段 2 补 theme/renderEmpty。
 */
const CsApp = defineComponent({
  name: 'CsApp',
  setup() {
    return () =>
      h(ConfigProvider, { prefixCls: 'ice-' }, { default: () => h(App) })
  },
})

const app = createApp(CsApp)
app.use(createPinia())
app.mount('#app')
