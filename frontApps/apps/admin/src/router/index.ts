import MainLayout from '@/layouts/MainLayout'
import {generatedChildrenRoutes} from './auto'
import {registerRoutes, router} from '@pkg/core'
// 移除登录判断拦截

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

// 同步注册到核心路由存储（期望一个路由数组），供基础布局与侧边菜单解析
registerRoutes([
  {
    path: '/',
    name: 'index',
    component: MainLayout as any,
    children: otherRoutes
  } as any
])

// 路由守卫：生产环境下拦截 test 路由，重定向至首页
router.beforeEach((to, _from, next) => {
  if (import.meta.env.PROD && to.path.startsWith('/test')) {
    next({ path: '/', replace: true })
  } else {
    next()
  }
})
export default router

export * from './jump'
