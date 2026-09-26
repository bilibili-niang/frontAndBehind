import MainLayout from '@/layouts/MainLayout'
import {generatedChildrenRoutes, getRawRouteMeta} from './auto'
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

// 覆盖 core 注册的 /login：原版是无布局独立页，未登录用户进入后无法返回首页；
// 这里替换为带落地页 Header 的版本（同名路由覆盖），登录表单复用 core 的 LoginView
router.addRoute({
  path: '/login',
  name: 'login',
  component: () => import('@/components/loginPage'),
  meta: {
    title: '登录',
    requiresAuth: false,
    hideInMenu: true
  }
})

// 兜底:未匹配路由直接渲染 404 组件。core 自带的同名匿名兜底会先注册并
// 抢占同分值路由,这里先移除它再挂独立实现的兜底页(redirect 到 /404 会
// 重挂载组件,其 showLoading 永不翻转,卡在「页面正在加载中」)
router.removeRoute('CoreNotFound')
router.addRoute({
  path: '/:pathMatch(.*)*',
  name: 'NotFound',
  component: () => import('@/views/error/404')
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

// 注册 Share 作品聚合路由（需要 :tmdbId 动态参数；auto.ts 仅按目录生成静态路径，动态段必须在此手动注册）
router.addRoute('root', {
  path: 'share/work/:key',
  name: 'ShareWork',
  component: () => import('@/views/share/work/index.tsx'),
  meta: {
    title: '作品详情',
    requiresAuth: false,
    hideInMenu: true,
    purePage: true
  }
})

// 注册 Share 系列（作品集合）路由（三级模型 P2，动态段同样需手动注册）
router.addRoute('root', {
  path: 'share/series/:seriesId',
  name: 'ShareSeries',
  component: () => import('@/views/share/series/index.tsx'),
  meta: {
    title: '系列详情',
    requiresAuth: false,
    hideInMenu: true,
    purePage: true
  }
})

// 注册 Share 分类页动态路由（0922 T3.2：auto.ts 只按目录生成 /share/category 静态路径，
// :slug 动态段必须在此手工注册——此前漏注册导致 /share/category/<slug> 直接 404）
router.addRoute('root', {
  path: 'share/category/:slug',
  name: 'ShareCategory',
  component: () => import('@/views/share/category/index.tsx'),
  meta: {
    title: '分类',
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
router.beforeEach(async (to, _from, next) => {
  // 0. 全局设置页面标题与 SEO 兜底 meta（routeMeta 声明了 description/keywords/noindex 才写；
  //    页面组件仍可用 useSeoMeta 覆盖更具体的值，卸载恢复由 useSeoMeta 自管）
  const pageTitle = to.meta?.title
  document.title = pageTitle ? `攒点工具-${pageTitle}` : '攒点工具 | 资源分享社区'
  const seoMeta = getRawRouteMeta(to.path)
  if (seoMeta?.description || seoMeta?.keywords?.length || seoMeta?.noindex) {
    const head = document.head
    const ensureMeta = (name: string, content: string) => {
      let el = head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
      if (!el) {
        el = document.createElement('meta')
        el.setAttribute('name', name)
        head.appendChild(el)
      }
      el.setAttribute('content', content)
    }
    if (seoMeta.description) ensureMeta('description', seoMeta.description)
    if (seoMeta.keywords?.length) ensureMeta('keywords', seoMeta.keywords.join(','))
    if (seoMeta.noindex) ensureMeta('robots', 'noindex, follow')
  }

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

  // 3. 角色路由过滤：meta.role 缺失则视为登录即可访问
  const requiredRole = (to.meta as any)?.role as string | string[] | undefined
  if (!requiredRole) {
    next()
    return
  }

  // 4. 先判断登录态：未登录 → 打开登录弹窗（区分 401/403 的关键）
  const auth = useAuthStore()
  // 整页登录页只写 localStorage 不同步 store（pkg:auth:login-success 事件兜底前的幂等恢复），
  // 防止 token 有效但 authStore 为空时把已登录用户误判回登录弹窗
  auth.initFromLocal()
  if (!auth.isLogin) {
    openLoginModal()
    next({ path: defaultRoutePath, replace: true })
    return
  }

  // 5. 角色 store 还没初始化完成（刚登录完 / 刷新页面），先拉取再校验，消除越权闪现窗口
  const permissionStore = usePermissionStore()
  if (!permissionStore.isLoaded) {
    await auth.initPermission()
  }

  // 6. 已登录 + 角色已加载 → 真正校验角色
  if (!permissionStore.hasRole(requiredRole)) {
    next({ path: '/403', replace: true })
    return
  }

  next()
})
export default router

export * from './jump'
