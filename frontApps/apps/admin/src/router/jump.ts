import router from '@/router'

// ============================================================
// 路由路径常量 — 统一管理项目中所有路由路径，避免硬编码字符串
// ============================================================
export const RoutePath = {
  // 首页
  LANDING: '/landing',
  WELCOME: '/welcome',
  HOME: '/home',

  // 认证
  LOGIN: '/login',

  // 简历
  RESUME_HOME: '/resume/home',
  RESUME_CREATE: '/resume/create',
  RESUME_LIST: '/resume/list',

  // 设置
  SETTING_ACCOUNT: '/seeting/profile',

  // 模板（仅开发环境可见）
  TEMPLATE: '/template',

  // 测试中心
  TEST: '/test',
  TEST_RESUME: '/test/resume',
  TEST_API: '/test/api',
  TEST_COMPONENTS: '/test/components',
  TEST_HOOKS: '/test/hooks',

  // 落地页各区块
  FEATURES: 'features',
  TEMPLATES: 'templates',
  ABOUT: 'about'
} as const

// ============================================================
// 路由跳转函数 — 封装常用跳转逻辑，统一管理
// ============================================================

/** 跳转首页 */
export const redirectIndex = () => {
  router.replace('/home/template')
}

/** 返回上一页 */
export const jumpBack = () => {
  router.back()
}

/** 跳转登录页 */
export const jumpLogin = () => {
  router.push(RoutePath.LOGIN)
}

/** 跳转落地页 */
export const jumpLanding = () => {
  router.push(RoutePath.LANDING)
}

/** 跳转欢迎页（进入管理后台入口） */
export const jumpWelcome = () => {
  router.push(RoutePath.WELCOME)
}

/** 跳转我的简历 */
export const jumpMyResume = () => {
  router.push(RoutePath.RESUME_HOME)
}

/** 跳转新建简历 */
export const jumpCreateResume = () => {
  router.push(RoutePath.RESUME_CREATE)
}

/** 跳转简历列表 */
export const jumpResumeList = () => {
  router.push(RoutePath.RESUME_LIST)
}

/** 跳转账号设置 */
export const jumpSettingAccount = () => {
  router.push(RoutePath.SETTING_ACCOUNT)
}

/** 跳转模板页 */
export const jumpTemplate = () => {
  router.push(RoutePath.TEMPLATE)
}

/** 跳转测试中心 */
export const jumpTest = () => {
  router.push(RoutePath.TEST)
}

/** 滚动到落地页顶部 */
export const scrollToTop = () => {
  const main = document.querySelector('.landing-main') as HTMLElement | null
  if (main) {
    main.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

/** 跳转落地页指定区块（平滑滚动） */
export const scrollToSection = (sectionId: string) => {
  const el = document.getElementById(sectionId)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}
