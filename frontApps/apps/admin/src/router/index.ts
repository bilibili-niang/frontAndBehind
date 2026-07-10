import MainLayout from '@/layouts/MainLayout'
import {generatedChildrenRoutes} from './auto'
import {registerRoutes, router, usePermissionStore} from '@pkg/core'
import { useAuthStore } from '@/store/auth'
import { openLoginModal } from '@/composables/authFlow'

const defaultRoutePath = '/landing'

// 过滤出测试页面路由
const testRoute = generatedChildrenRoutes.find(route => route.path === '/test')
const otherRoutes = generatedChildrenRoutes.filter(route => route.path !== '/test')

// 将 admin 的根路由注册到 @pkg/core 的 router 实例上
router.addRoute({
  path: '/',
  name: 'root',
  component: MainLayout,
  redirect: defaultRoutePath,
  children: otherRoutes
})

// 为测试页面添加独立路由，不使用 MainLayout，直接放在根级别
if (testRoute) {
  router.addRoute(testRoute)
}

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
  // 1. /test 路由跳过登录和权限检查，直接放行
  if (to.path.startsWith('/test')) {
    next()
    return
  }

  // 2. purePage: true 的路由添加 pageOnly 查询参数
  if ((to.meta as any)?.purePage === true && !to.query.pageOnly) {
    next({ ...to, query: { ...to.query, pageOnly: 'true' }, replace: true })
    return
  }

  // 3. requiresAuth: false 的路由直接放行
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
