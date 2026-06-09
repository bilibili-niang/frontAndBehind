import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { initGlobalStyles } from './styles/global-styles'
import { Button, Modal, registerPlugins } from '@pkg/ui'
import { initDevConsoleCapture } from './api/client'

const app = createApp(App)

initGlobalStyles()
  .catch((error) => {
    console.error('[file-manager] initGlobalStyles failed:', error)
  })
  .finally(() => {
    initDevConsoleCapture()
    app.use(createPinia())
    app.use(router)
    registerPlugins(app)
    app.component('Button', Button)
    app.component('Modal', Modal)
    app.mount('#app')
  })
