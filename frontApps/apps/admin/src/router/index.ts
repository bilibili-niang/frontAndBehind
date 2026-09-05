import MainLayout from '@/layouts/MainLayout'
import {generatedChildrenRoutes} from './auto'
import {sharePublicRoutes} from './share-public'
import {registerRoutes, router, usePermissionStore} from '@pkg/core'
import { useAuthStore } from '@/store/auth'
import { openLoginModal } from '@/composables/authFlow'

const defaultRoutePath = '/landing'

// 过滤出测试页面路由（提取子路由作为嵌套 children）
const testRouteRaw = generatedChildrenRoutes.find(route => route.path === '/test')
const testChildRoutes = generatedChildrenRoutes.filter(route => route.path.startsWith('/test/') && route.path !== '/test')
const otherRoutes = generatedChildrenRoutes.filter(route => route.path !== '/test' && !route.path.startsWith('/test/'))

// 将 admin 的根路由注册到 @pkg/core 的 router 实例上
router.addRoute({
  path: '/',
  name: 'root',
  component: MainLayout,
  redirect: defaultRoutePath,
  children: otherRoutes
})

// 测试页面：嵌套路由，父组件包含 RouterView
router.addRoute({
  path: '/test',
  name: 'test',
  component: () => import('@/views/test/index.tsx'),
  children: testChildRoutes.map(route => ({
    ...route,
    path: route.path.replace('/test/', '')  // 子路由去掉 /test/ 前缀
  }))
})

// 注册 403 错误页面（不通过 auto.ts 自动生成，避免被权限守卫拦截）
router.addRoute({
  path: '/403',
  name: 'Error403',
  component: () => import('@/views/error/403/index.tsx'),
  meta: {
    title: '403 无权访问',
    requiresAuth: false,
    hideInMenu: true,
    order: 0
  }
})

// 注册 Share 详情路由（需要 :id 动态参数，添加到 root 路由下）
router.addRoute('root', {
  path: 'share/detail/:id',
  name: 'ShareDetail',
  component: () => import('@/views/share/detail/index.tsx'),
  meta: {
    title: '分享详情',
    requiresAuth: false,
    hideInMenu: true,
    purePage: true
  }
})

// 注册 Share 公开路由（不鉴权；ENG-203）
sharePublicRoutes.forEach((route) => {
  router.addRoute(route as any)
})

// 旧版线上部署的 C 端路由为 /shares/*（书签与搜索引擎收录的是该形态），
// 现行路由为 /share/*，这里做兼容重定向，避免旧链接落到登录页/404
router.addRoute({
  path: '/shares/:pathMatch(.*)*',
  name: 'SharesLegacyRedirect',
  redirect: (to) => {
    const match = to.params.pathMatch
    const rest = (Array.isArray(match) ? match.join('/') : String(match ?? '')).replace(/\/+$/, '')
    return { path: `/share/${rest}`, query: to.query, replace: true }
  }
})

// 生产部署切换后，旧会话引用的 chunk hash 已被新部署删除，动态 import 会 404
// （控制台表现为 Failed to fetch dynamically imported module + 页面白屏）。
// 捕获此类错误整页重载一次，用新 index.html 引用的新 chunk；5 秒内只重载一次防循环
router.onError((error) => {
  const message = String((error as Error)?.message || '')
  if (!/Failed to fetch dynamically imported module|Importing a module script failed|Loading( CSS)? chunk .* failed/i.test(message)) {
    return
  }
  const storageKey = 'router-chunk-reload-at'
  const lastReloadAt = Number(sessionStorage.getItem(storageKey) || 0)
  if (Date.now() - lastReloadAt < 5000) return
  sessionStorage.setItem(storageKey, String(Date.now()))
  window.location.reload()
})

// 同步注册到核心路由存储（期望一个路由数组），供基础布局与侧边菜单解析
registerRoutes([
  {
    path: '/',
    name: 'index',
    component: MainLayout as any,
    children: otherRoutes
  } as any
])

// 路由守卫：生产环境下拦截 test 路由，重定向至首页；区分登录态与权限不足
router.beforeEach((to, _from, next) => {
  // 0. 全局设置页面标题（SEO）
  const pageTitle = to.meta?.title
  document.title = pageTitle ? `${pageTitle} - 资源分享社区` : '资源分享社区 | 网盘资源聚合与影视资讯平台'

  // 1. /test 路由跳过登录和权限检查，直接放行
  if (to.path.startsWith('/test')) {
    next()
    return
  }

  // 2. requiresAuth: false 的路由直接放行
  if ((to.meta as any)?.requiresAuth === false) {
    next()
    return
  }

  // 3. 权限路由过滤：meta.permission 缺失则视为公开页面
  const requiredPermission = (to.meta as any)?.permission as string | undefined
  if (!requiredPermission) {
    next()
    return
  }

  // 4. 先判断登录态：未登录 → 打开登录弹窗（区分 401/403 的关键）
  const auth = useAuthStore()
  if (!auth.isLogin) {
    openLoginModal()
    next({ path: defaultRoutePath, replace: true })
    return
  }

  // 5. 权限 store 还没初始化完成（刚登录完 / 刷新页面），先放行一次
  const permissionStore = usePermissionStore()
  if (!permissionStore.isLoaded) {
    next()
    return
  }

  // 6. 已登录 + 权限已加载 → 真正校验权限
  if (!permissionStore.hasPermission(requiredPermission)) {
    next({ path: '/403', replace: true })
    return
  }

  next()
})
export default router

export * from './jump'
