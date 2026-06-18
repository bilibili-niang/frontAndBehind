import { openLoginModal, waitForLogin } from './authFlow'
import { useAuthStore } from '@/store/auth'

/**
 * 登录守卫 Hook
 * 用于包装需要登录才能执行的操作
 *
 * @example
 * ```tsx
 * const { requireLogin } = useLoginGuard()
 *
 * // 点击按钮时检查登录状态
 * <Button onClick={() => requireLogin(() => jumpCreateResume())}>
 *   开始制作简历
 * </Button>
 * ```
 */
export function useLoginGuard() {
  const authStore = useAuthStore()

  /**
   * 需要登录的操作包装器
   * - 已登录：直接执行 action
   * - 未登录：弹出登录框，等待登录成功后执行 action
   *
   * @param action 需要登录后才能执行的动作
   * @returns Promise，登录成功则执行 action，用户取消登录则不执行
   */
  const requireLogin = async (action: () => void | Promise<void>) => {
    if (authStore.isLogin) {
      // 已登录，直接执行
      return action()
    }

    // 未登录，打开登录框并等待
    openLoginModal()
    await waitForLogin()
    // 登录成功后执行
    return action()
  }

  return {
    requireLogin
  }
}
