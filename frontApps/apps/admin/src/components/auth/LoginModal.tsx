// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（4 处 TS2322 报错），统一在 ui 库重构时再放开
import { defineComponent, ref } from 'vue'
import { openLoginModal, closeLoginModal, loginVisible, notifyLoginSuccess } from '@/composables/authFlow'
import { $login } from '@/api'
import { useAuthStore } from '@/store/auth'
import { message, Modal, Input, Button } from '@pkg/ui'
import './LoginModal.scss'

export default defineComponent({
  name: 'LoginModal',
  setup() {
    const auth = useAuthStore()
    const userName = ref('')
    const password = ref('')
    const loading = ref(false)

    const submit = async () => {
      if (!userName.value || !password.value) {
        message.error('请输入用户名与密码')
        return
      }
      try {
        loading.value = true
        const res = await $login({ userName: userName.value, password: password.value })
        if (res.success) {
          const { token, userInfo } = res.data
          auth.setAuth(token, userInfo)
          // 登录成功提示已在 authFlow.tsx 中处理
          notifyLoginSuccess()
        } else {
          message.error(res.msg || '登录失败')
        }
      } catch (e: any) {
        message.error(e?.message || '请求失败')
      } finally {
        loading.value = false
      }
    }

    const onClose = () => {
      closeLoginModal()
    }

    return () => (
      <Modal
        modelValue={loginVisible.value}
        onUpdate:modelValue={(v: boolean) => (v ? openLoginModal() : onClose())}
        title="登录"
        width={420}
        persistent
        v-slots={{
          actions: () => (
            <div class="w-full flex justify-end gap-2">
              <Button variant="text" onClick={onClose} disabled={loading.value}>取消</Button>
              <Button 
                type="primary"
                onClick={submit} loading={loading.value}>登录</Button>
            </div>
          )
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div class="flex flex-col gap-4">
            <Input
              label="用户名"
              variant="outlined"
              density="comfortable"
              hideDetails
              modelValue={userName.value}
              onUpdate:modelValue={(v: string) => (userName.value = v)}
            />
            <Input
              label="密码"
              type="password"
              variant="outlined"
              density="comfortable"
              hideDetails
              modelValue={password.value}
              onUpdate:modelValue={(v: string) => (password.value = v)}
            />
            <button type="submit" class="login-modal__hidden-submit" />
          </div>
        </form>
      </Modal>
    )
  }
})
