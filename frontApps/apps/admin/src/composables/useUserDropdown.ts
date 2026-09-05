import { computed } from 'vue'
import { useAuthStore } from '@/store/auth'
import { useLoginGuard } from '@pkg/core'
import { jumpLanding, jumpMyResume, jumpSettingAccount, jumpWelcome } from '@/router/jump'

/**
 * 用户下拉菜单公共逻辑
 * 供 LandingHeader 和 MainLayout 共用
 */
export function useUserDropdown() {
  const auth = useAuthStore()
  const { requireLogin } = useLoginGuard()

  console.log('[useUserDropdown] init, auth.isLogin:', auth.isLogin, 'userInfo:', auth.userInfo)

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

  const menuItems = computed(() => [
    { label: '我的简历', onClick: () => requireLogin(() => jumpMyResume()) },
    { label: '账号设置', onClick: () => requireLogin(() => jumpSettingAccount()) },
    { label: '进入管理后台', onClick: () => requireLogin(() => jumpWelcome()) },
    { label: '退出登录', onClick: onLogout, danger: true },
  ])

  return { auth, userName, avatar, initials, menuItems }
}
