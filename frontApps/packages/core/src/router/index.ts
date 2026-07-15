import { createRouter, createWebHashHistory, type RouteRecordRaw, type NavigationGuardNext } from 'vue-router'

import BasicLayout, { BasicLayoutException } from '../components/layouts/basic-layout'
import PageView from '../components/layouts/page-view'
import Exception404 from '../views/exception/404'
import useBasicLayoutStore from '../stores/basic-layout'
import useUserStore from '../stores/user'
import usePermissionStore from '../stores/permission'
import blank from '../views/exception/blank'
import { last } from 'lodash-es'
import { AppProgress } from '../components/baseApp'

export { BasicLayout, PageView, Exception404 }

export type IRoute = RouteRecordRaw & {
  meta?: {
    /** 标题 */
    title?: string
    /** 图标 */
    icon?: string
    /** 在菜单栏隐藏 */
    hiddenInMenu?: boolean
    /** 在标签页隐藏 */
    hiddenInTab?: boolean
    /** 开启状态缓存 */
    keepAlive?: boolean

    /** 展示面包屑，仅 BasicLayout 有效 */
    showBreadcrumb?: boolean
    /** 展示标签页，仅 BasicLayout 有效 */
    showLabelTab?: boolean
  }
}
const router = createRouter({
  // 使用 hash 路由：URL 形如 /#/login，刷新时浏览器只请求 /，避免 Vercel 把 /login 当作静态资源返回 404
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      meta: { title: 'login', hiddenInTab: true, hiddenInMenu: true },
      component: () => import('../views/login')
    },
    {
      path: '/404',
      name: '404',
      meta: { title: '404', hiddenInTab: true, hiddenInMenu: true },
      component: Exception404
    },
    {
      path: '/blank',
      name: 'blank',
      meta: {
        title: '',
        hiddenInTab: true,
        hiddenInMenu: true
      },
      component: blank
    },
    {
      path: '/:pathMatch(.*)*',
      component: BasicLayoutException
    }
  ]
})

/**
 * 校验路径是否匹配白名单
 * 支持精确匹配与前缀匹配(/test 匹配 /test 与 /test/xxx)
 * @param targetPath 当前跳转路径
 * @param publicPaths 白名单路径列表
 * @returns 是否放行
 */
function isPublicPath(targetPath: string, publicPaths: string[]): boolean {
  return publicPaths.some(p => p === targetPath || targetPath.startsWith(p + '/'))
}

/**
 * 检查路由权限
 * @param to 目标路由
 * @param permissionStore 权限 store
 * @returns 是否有权限
 */
function checkRoutePermission(to: any, permissionStore: ReturnType<typeof usePermissionStore>): boolean {
  // 不需要权限的路由
  const publicPaths = ['/login', '/landing', '/404', '/blank', '/test', '/weather', '/car3d']
  if (isPublicPath(to.path, publicPaths)) {
    return true
  }

  // 检查是否需要特定权限
  const requiredPermission = to.meta?.permission as string | undefined
  if (requiredPermission) {
    return permissionStore.hasPermission(requiredPermission)
  }

  // 检查是否需要特定角色
  const requiredRole = to.meta?.role as string | undefined
  if (requiredRole) {
    return permissionStore.hasRole(requiredRole)
  }

  // 默认允许访问
  return true
}

router.beforeEach(async (to, from, next) => {
  AppProgress.start()
  console.log('[Router] beforeEach:', { to: to.path, from: from?.path, userInfo: useUserStore().userInfo })

  const permissionStore = usePermissionStore()
  const userStore = useUserStore()

  // 0. 白名单路由直接放行
  const publicPaths = ['/login', '/landing', '/404', '/blank', '/test', '/weather', '/car3d']
  if (isPublicPath(to.path, publicPaths)) {
    console.log('[Router] Public path, allowing access')
    next()
    return
  }

  // 1. 检查是否已登录
  console.log('[Router] Checking login status:', { isLogin: userStore.isLogin, userInfo: userStore.userInfo })
  if (!userStore.isLogin) {
    // 尝试从本地存储判断是否有 Token
    const token = localStorage.getItem('Blade-Auth') || localStorage.getItem('Authorization')
    console.log('[Router] Not logged in, token:', token ? 'exists' : 'none')
    if (token) {
      // 有 Token 但未登录（可能是刷新页面），尝试获取用户信息
      try {
        console.log('[Router] Token exists, fetching user info...')
        await userStore.getUserInfo()
        console.log('[Router] After getUserInfo:', { isLogin: userStore.isLogin, userInfo: userStore.userInfo })
        if (userStore.isLogin) {
          // 获取成功，继续后续逻辑
          // 如果访问的是登录页，重定向到首页
          if (to.path === '/login') {
             console.log('[Router] Logged in but accessing login, redirecting to /')
             next('/')
             return
          }
          // 检查权限（仅在权限已加载后才校验）
          if (permissionStore.isLoaded && !checkRoutePermission(to, permissionStore)) {
             next('/404')
             return
          }
          console.log('[Router] Allowing access to:', to.path)
          next()
          return
        }
      } catch (e) {
        console.error('[Router] 自动登录失败', e)
      }
    }

    // 无 Token 或 获取用户信息失败
    if (to.path !== '/login') {
      console.log('[Router] No token or getUserInfo failed, redirecting to /login')
      next('/login')
      return
    }
  }

  // 2. 已登录用户访问登录页，重定向到首页
  if (userStore.isLogin && to.path === '/login') {
    console.log('[Router] Already logged in but accessing login, redirecting to /')
    next('/')
    return
  }

  // 3. 检查权限（仅在权限已加载后才校验，避免刷新页面时权限未加载导致误跳 404）
  if (userStore.isLogin && permissionStore.isLoaded && !checkRoutePermission(to, permissionStore)) {
    // 无权限，跳转到 403 或 404
    next('/404')
    return
  }

  next()
})

router.afterEach((to, from, failure) => {
  AppProgress.done()
  const basicLayoutStore = useBasicLayoutStore()
  if (to.meta?.hiddenInTab !== true) {
    basicLayoutStore.addPageTab({
      key: to.name as string,
      label: (to.meta?.title ?? to.name) as string,
      path: to.path
    })
  }
  basicLayoutStore.toggleTab(to.name as string)

  window.parent?.postMessage?.(
    {
      url: window.location.href,
      route: last(to.matched)?.path,
      path: to.path,
      ice: true
    },
    '*'
  )
})

export default router

/** 路由初始化完成 */
router.isReady().then(() => {
  useUserStore()
})

export const defineRoute = (route: IRoute) => route
;(window as any).__router__ = router

/** 注册路由 */
export const registerRoutes = (routes: IRoute[]) => {
  // 这里防止 pinia尚未挂载导致出错。
  setTimeout(() => {
    useBasicLayoutStore().registerRoutes(routes)
  })
}
