import { computed } from 'vue'
import { useAuthStore } from '@/store/auth'
import { useLoginGuard } from '@pkg/core'
import emitter from '@pkg/core/src/utils/emitter'
import { jumpLanding, jumpMyResume, jumpPlayHistory, jumpSettingAccount, jumpWelcome } from '@/router/jump'

/**
 * 用户下拉菜单公共逻辑
 * 供 LandingHeader 和 MainLayout 共用
 */
export function useUserDropdown() {
  const auth = useAuthStore()
  const { requireLogin } = useLoginGuard()


  const userName = computed(() => {
    const info: any = auth.userInfo || {}
    return info.userName || info.nickname || info.name || '用户'
  })

  const avatar = computed(() => {
    const info: any = auth.userInfo || {}
    return info.avatar || null
  })

  const initials = computed(() => String(userName.value || 'U').slice(0, 1).toUpperCase())

  const onLogout = async () => {
    try {
      await auth.logout()
    } catch (e) {
      // ignore
    } finally {
      jumpLanding()
    }
  }

  // 2026-10-05 令牌过期感知：菜单按 isLogin（含 JWT 有效期检查）分支渲染——
  // 过期令牌不再展示「已登录菜单」，用户菜单点开即见「登录」入口（原现象：
  // 头像显示已登录、点击却弹重登框，登录态与令牌有效期脱钩）
  const menuItems = computed(() =>
    auth.isLogin
      ? [
          { label: '我的简历', onClick: () => requireLogin(() => jumpMyResume()) },
          { label: '播放历史', onClick: () => requireLogin(() => jumpPlayHistory()) },
          { label: '账号设置', onClick: () => requireLogin(() => jumpSettingAccount()) },
          { label: '进入管理后台', onClick: () => requireLogin(() => jumpWelcome()) },
          { label: '退出登录', onClick: onLogout, danger: true },
        ]
      : [
          { label: '登录', onClick: () => emitter.emit('login-required', {}) },
        ],
  )

  return { auth, userName, avatar, initials, menuItems }
}
