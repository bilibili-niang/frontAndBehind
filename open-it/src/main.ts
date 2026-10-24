import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './design/base.scss'

import { useSettingsStore } from './stores/settings'
import { useHistoryStore } from './stores/history'

const app = createApp(App)
app.use(createPinia())

// 启动即恢复本地状态（设置先载，主题立即可用；历史从 rusqlite 拉取）
const settings = useSettingsStore()
settings.load()
const history = useHistoryStore()
void history.load()

app.mount('#app')
