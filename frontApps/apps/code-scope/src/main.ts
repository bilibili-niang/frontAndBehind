import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { useProjectStore } from './stores/project'
// 全局令牌与 ice- 前缀基础样式（admin 同款接入姿势，技术调查 §3.2）
import '@pkg/styles'

const pinia = createPinia()
const app = createApp(App)
app.use(pinia)
app.mount('#app')

// E2E 冒烟钩子：?e2eProject=<路径> 自动打开项目（配合 CODESCOPE_E2E_PROJECT 注入）
const e2eProject = new URLSearchParams(location.search).get('e2eProject')
if (e2eProject) {
  const store = useProjectStore(pinia)
  void store.openProject(e2eProject)
}
