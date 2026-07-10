import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import { DEFAULT_TAB, TAB_ITEMS, TAB_ALIASES } from '@/config/tabs'
import { isElectron } from '@/utils/electron'

const router = createRouter({
  // Electron 生产模式使用 hash history（file:// 协议不支持 History API）
  history: isElectron() ? createWebHashHistory() : createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: DEFAULT_TAB
    },
    ...TAB_ITEMS.map((item) => ({
      path: item.path,
      name: item.name,
      component: () => {
        switch (item.path) {
          case '/qrcode': return import('@/views/QrCodeGenerator/index.tsx')
          case '/search': return import('@/views/FileSearch/index')
          case '/photo-organize': return import('@/views/PhotoOrganize/index')
          case '/file-share': return import('@/views/FileShare')
          case '/api-docs': return import('@/views/ApiDocs/index.vue')
          case '/network': return import('@/views/NetworkMock/index.vue')
          case '/countdown': return import('@/views/Countdown/index.vue')
          case '/calculator': return import('@/views/Calculator/index.vue')
          case '/clipboard': return import('@/views/ClipboardHistory/index.vue')
          case '/portkiller': return import('@/views/PortKiller/index.vue')
          case '/dedup': return import('@/views/Dedup/index')
          case '/settings': return import('@/views/Settings/index.tsx')
          default: return import('@/views/QrCodeGenerator/index.tsx')
        }
      }
    }))
  ]
})

Object.entries(TAB_ALIASES).forEach(([alias, path]) => {
  router.addRoute({
    path: `/${alias}`,
    redirect: path
  })
})

export default router
