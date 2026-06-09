import { reactive, ref } from 'vue'
import router from '@/router'
import { Input, message, Button } from '@pkg/ui'
import { $login } from '@/api'
import { useModal } from '@pkg/core'
import { useAuthStore } from '@/store/auth'
import { useUserStore } from '@pkg/core'
import md5 from 'blueimp-md5'

// 全局登录弹窗可见状态
export const loginVisible = ref(false)

// 待跳转的受保护路由
export let pendingPath: string | null = null
export const setPendingPath = (path: string | null) => {
  pendingPath = path
}

// 登录完成回调队列（用于请求 401 后等待登录再重试）
const loginWaiters: Array<() => void> = []

let ctrl: any = null
let isSubmitting = false
let hasShownSuccess = false

function ensureModal() {
  if (ctrl) return ctrl
  const state = reactive({ userName: '', password: '', loading: false })
  const auth = useAuthStore()

  const submit = async () => {
    if (isSubmitting) return // 防止重复提交
    if (!state.userName || !state.password) {
      message.error('请输入用户名与密码')
      return
    }
    try {
      isSubmitting = true
      state.loading = true
      const res = await $login({ userName: state.userName, password: md5(state.password) })
      if (res.success) {
        const { token, userInfo } = res.data
        auth.setAuth(token, userInfo)
        // 同步更新 core 包中的 userStore，确保头像区域立即显示
        try {
          const userStore = useUserStore()
          userStore.userInfo = {
            id: userInfo.id,
            account: userInfo.userName,
            name: userInfo.userName,
            avatar: userInfo.avatar,
            phone: '',
            realName: null,
            status: 1,
            merchantId: '',
            merchantName: ''
          }
        } catch (e) {
          // core store 可能未初始化，忽略
        }
        // 防止重复显示登录成功提示
        if (!hasShownSuccess) {
          hasShownSuccess = true
          message.success('登录成功')
        }
        notifyLoginSuccess()
      } else {
        message.error(res.msg || '登录失败')
      }
    } catch (e: any) {
      message.error(e?.message || '请求失败')
    } finally {
      state.loading = false
      isSubmitting = false
    }
  }

  ctrl = useModal({
    title: '登录',
    width: 420,
    persistent: true,
    content: () => (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          submit()
        }}
      >
        <div class="flex flex-col gap-4 p-3">
          <Input
            label="用户名"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={state.userName}
            onUpdate:modelValue={(v: string) => (state.userName = v)}
            onKeyup={(e: KeyboardEvent) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                submit()
              }
            }}
          />
          <Input
            label="密码"
            type="password"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={state.password}
            onUpdate:modelValue={(v: string) => (state.password = v)}
            onKeyup={(e: KeyboardEvent) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                submit()
              }
            }}
          />
        </div>
      </form>
    ),
    actions: () => (
      <div class="w-full flex justify-end gap-2">
        <Button variant="text"
                disabled={state.loading}
                onClick={() => closeLoginModal()}>取消</Button>
        <Button color="primary"
                loading={state.loading}
                onClick={(e: Event) => {
                  e.preventDefault()
                  e.stopPropagation()
                  submit()
                }}>登录</Button>
      </div>
    )
  })
  return ctrl
}

export function openLoginModal() {
  try {
    // 重置登录成功提示标志
    hasShownSuccess = false
    ensureModal()?.open()
    loginVisible.value = true
  } catch (e) {
    throw new Error(e)
  }
}

export function closeLoginModal() {
  ensureModal().close()
  loginVisible.value = false
}

export function waitForLogin(): Promise<void> {
  return new Promise<void>((resolve) => {
    loginWaiters.push(resolve)
  })
}

export function notifyLoginSuccess() {
  // 关闭弹窗并唤醒所有等待者
  closeLoginModal()
  while (loginWaiters.length) {
    const fn = loginWaiters.shift()!
    try {
      fn()
    } catch (_e) {
      void 0
    }
  }
  // 如果存在待跳转路径，登录成功后自动重定向
  if (pendingPath) {
    const target = pendingPath
    pendingPath = null
    router.replace(target)
  }
}
