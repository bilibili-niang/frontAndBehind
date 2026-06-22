import { reactive, ref } from 'vue'
import router from '@/router'
import { Input, message, Button } from '@pkg/ui'
import { $login, $register } from '@/api'
import { useModal } from '@pkg/core'
import { useAuthStore } from '@/store/auth'
import { useUserStore } from '@pkg/core'

// 全局登录弹窗可见状态
export const loginVisible = ref(false)

// 待预填到登录框的用户名（注册成功后传递）
const pendingUserName = ref('')

// 待跳转的受保护路由
export let pendingPath: string | null = null

// 登录完成回调队列（用于请求 401 后等待登录再重试）
const loginWaiters: Array<() => void> = []

let ctrl: any = null
let isSubmitting = false
let hasShownSuccess = false

// 注册状态：email / userName / password / confirmPassword
const registerState = reactive({
  email: '',
  userName: '',
  password: '',
  confirmPassword: '',
  loading: false,
})

function ensureModal() {
  if (ctrl) return ctrl
  const state = reactive({ userName: pendingUserName.value || '', password: '', loading: false })
  const auth = useAuthStore()

  // 切换到注册表单
  const switchToRegister = () => {
    ensureModal().close()
    registerState.email = ''
    registerState.userName = state.userName
    registerState.password = ''
    registerState.confirmPassword = ''
    ensureRegisterModal()?.open()
    loginVisible.value = true
  }

  const submit = async () => {
    if (isSubmitting) return // 防止重复提交
    if (!state.userName || !state.password) {
      message.error('请输入用户名与密码')
      return
    }
    try {
      isSubmitting = true
      state.loading = true
      const res = await $login({ userName: state.userName, password: state.password })
      if (res.success) {
        const { token, userInfo } = res.data
        auth.setAuth(token, userInfo)
        // 初始化权限数据（异步，不阻塞登录流程）
        auth.initPermission().catch(() => { /* 权限初始化失败不阻塞 */ })
        pendingUserName.value = ''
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
    afterClose: () => {
      // 弹窗关闭后重置 ctrl，下次调用时会重新创建
      ctrl = null
    },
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
          <div class="text-right">
            <button
              type="button"
              class="text-sm text-primary cursor-pointer bg-transparent border-none"
              onClick={switchToRegister}
            >
              还没有账号？立即注册
            </button>
          </div>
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

// 注册弹窗
let registerCtrl: any = null

export function ensureRegisterModal() {
  if (registerCtrl) return registerCtrl

  const doRegister = async () => {
    if (isSubmitting) return
    const { email, userName, password, confirmPassword } = registerState

    if (!email) {
      message.error('请输入邮箱')
      return
    }
    if (!userName || userName.length < 2 || userName.length > 10) {
      message.error('用户名需2-10位')
      return
    }
    if (!password || password.length < 6 || password.length > 20) {
      message.error('密码长度需6-20位')
      return
    }
    if (password !== confirmPassword) {
      message.error('两次密码输入不一致')
      return
    }

    try {
      isSubmitting = true
      registerState.loading = true
      const res = await $register({ userName, email, password })
      if (res.success) {
        message.success('注册成功，请登录')
        // 关闭注册弹窗，打开登录弹窗并预填用户名
        ensureRegisterModal()?.close()
        registerVisible.value = false
        pendingUserName.value = userName
        ensureModal().open()
        loginVisible.value = true
      } else {
        message.error(res.msg || '注册失败')
      }
    } catch (e: any) {
      message.error(e?.message || '注册失败')
    } finally {
      registerState.loading = false
      isSubmitting = false
    }
  }

  // 切换回登录
  const switchToLogin = () => {
    ensureRegisterModal()?.close()
    registerVisible.value = false
    ensureModal()?.open()
    loginVisible.value = true
  }

  registerCtrl = useModal({
    title: '注册账号',
    width: 420,
    afterClose: () => {
      // 弹窗关闭后重置 registerCtrl，下次调用时会重新创建
      registerCtrl = null
    },
    content: () => (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          doRegister()
        }}
      >
        <div class="flex flex-col gap-4 p-3">
          <Input
            label="邮箱"
            type="email"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={registerState.email}
            onUpdate:modelValue={(v: string) => (registerState.email = v)}
          />
          <Input
            label="用户名"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={registerState.userName}
            onUpdate:modelValue={(v: string) => (registerState.userName = v)}
          />
          <Input
            label="密码"
            type="password"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={registerState.password}
            onUpdate:modelValue={(v: string) => (registerState.password = v)}
          />
          <Input
            label="确认密码"
            type="password"
            variant="outlined"
            density="comfortable"
            hideDetails
            modelValue={registerState.confirmPassword}
            onUpdate:modelValue={(v: string) => (registerState.confirmPassword = v)}
            onKeyup={(e: KeyboardEvent) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                doRegister()
              }
            }}
          />
          <div class="text-right">
            <button
              type="button"
              class="text-sm text-primary cursor-pointer bg-transparent border-none"
              onClick={switchToLogin}
            >
              已有账号？立即登录
            </button>
          </div>
        </div>
      </form>
    ),
    actions: () => (
      <div class="w-full flex justify-end gap-2">
        <Button variant="text"
                disabled={registerState.loading}
                onClick={() => {
                  ensureRegisterModal()?.close()
                  registerVisible.value = false
                }}>
          取消
        </Button>
        <Button color="primary"
                loading={registerState.loading}
                onClick={(e: Event) => {
                  e.preventDefault()
                  e.stopPropagation()
                  doRegister()
                }}>
          注册
        </Button>
      </div>
    )
  })
  return registerCtrl
}

export const registerVisible = ref(false)

export function openLoginModal() {
  // 重置登录成功提示标志
  hasShownSuccess = false
  pendingUserName.value = ''
  // ensureModal() 内部 useModal() 会自动打开弹窗，无需调用 open()
  ensureModal()
  loginVisible.value = true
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
