import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import request from '../api/request'
import { message, Modal } from '@pkg/ui'
import { $logout } from '../api/login'

interface IUserInfo {
  account: string
  avatar: string | null
  id: string
  name: string
  phone: string
  realName: string | null
  status: number
}

const useUserStore = defineStore('USER', () => {
  const userInfo = ref<IUserInfo | null>(null)
  const isLogin = computed(() => {
    return userInfo.value !== null
  })
  const getUserInfo = async () => {
    console.log('[UserStore] getUserInfo called')
    try {
      const res = await request({
        url: '/api/user/me',
        method: 'get'
      })
      console.log('[UserStore] getUserInfo response:', res.data)
      userInfo.value = res.data
      console.log('[UserStore] userInfo set to:', userInfo.value)
    } catch (err) {
      console.log('[UserStore] 获取用户信息失败：', err)
    }
  }

  console.log('[UserStore] Initializing store, calling getUserInfo...')
  getUserInfo()

  const logout = () => {
    Modal.confirm({
      title: '退出登录',
      content: '您确定要退出登录吗？',
      onOk: async () => {
        const msg = message.info('正在退出登录...')
        // 立即清除本地认证信息，不依赖 API 响应
        userInfo.value = null
        localStorage.removeItem('Blade-Auth')
        try {
          await $logout()
          console.log('退出登录')
        } catch {
          // 即使退出接口失败，本地已清除，直接跳转
        } finally {
          msg?.()
          // 动态导入 router 避免循环依赖
          const { default: router } = await import('../router')
          setTimeout(() => {
            router.replace('/login')
            message.info('您已安全退出登录')
          }, 500)
        }
      }
    })
  }

  return {
    userInfo,
    isLogin,
    getUserInfo,
    logout
  }
})

export default useUserStore
