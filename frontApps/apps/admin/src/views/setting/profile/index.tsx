import { defineComponent, onMounted, reactive, ref } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import { Button, Input, message, Tabs, TabPane, Spin, Switch, Modal } from '@pkg/ui'
import { useUserStore } from '@pkg/core'
import { $accountUpdate, $accountDetail, $changePassword } from '@pkg/core'
import { reqResolve } from '@pkg/utils'
import { LegoImageUploader } from '@pkg/core'
import request from '@/api/request'
import './style.scss'

/**
 * avatar 字段可能存应用内相对路径（如历史默认值 '/defaultAvatar.png'）。
 * 应用部署在 /pkg-admin/ 子路径下，根绝对路径会解析到域名根 404，
 * 这里统一补 PUBLIC_BASE 前缀；完整 URL（http/data/blob）原样使用。
 * avatar 为空时用 public 下的 /defaultAvatar.png（同样补前缀）。
 * 注意用 vite define 注入的 VITE_APP_PUBLIC_BASE，而非 import.meta.env.BASE
 * （后者在 dev 模块图里不会被静态替换，运行时为 undefined）。
 */
const resolveAvatarSrc = (avatar?: string | null) => {
  const base = (import.meta.env.VITE_APP_PUBLIC_BASE || '/').replace(/\/$/, '')
  const value = avatar || '/defaultAvatar.png'
  if (/^(https?:|data:|blob:)/.test(value)) return value
  if (value.startsWith('/')) return `${base}${value}`
  return value
}

export const routeMeta: RouteMeta = {
  title: '账号设置',
  description: '管理你的个人信息、头像、密码等账号安全设置。',
  keywords: ['账号设置', '个人信息', '密码修改'],
  order: 98,
  hideInMenu: true,
}

export default defineComponent({
  name: 'AccountProfile',
  setup() {
    const userStore = useUserStore()
    const activeTab = ref('basic')

    // ---- 基本信息 表单 ----
    const profileForm = reactive({
      userName: '',
      email: '',
      avatar: '' as string | null,
    })
    const profileLoading = ref(false)
    const pageLoading = ref(true)

    // 初始化：从 userStore 填充数据，email 需额外请求
    const initFormData = async () => {
      if (userStore.userInfo) {
        profileForm.userName = userStore.userInfo.name || ''
        profileForm.avatar = userStore.userInfo.avatar
      }
      // /api/user/me 不返回 email，需调用 $accountDetail 补充
      if (userStore.userInfo?.id) {
        try {
          const detail = await $accountDetail(userStore.userInfo.id)
          profileForm.email = detail.data?.email || ''
        } catch {
          // email 获取失败不影响页面展示
        }
      }
      pageLoading.value = false
    }

    // 页面挂载时加载数据
    onMounted(() => {
      if (!userStore.userInfo) {
        userStore.getUserInfo().finally(() => initFormData())
      } else {
        initFormData()
      }
      fetchBindStatus()
    })

    // 保存基本信息
    const handleSaveProfile = async () => {
      if (!userStore.userInfo?.id) return
      profileLoading.value = true
      try {
        const result = await reqResolve(
          $accountUpdate(userStore.userInfo.id, {
            userName: profileForm.userName || undefined,
            email: profileForm.email || undefined,
            avatar: profileForm.avatar || undefined,
          })
        ).reqToast({ successMsg: '保存成功', errorMsg: '保存失败' })
        if (result?.isSuccess()) {
          // 同步本地状态（userName 变了 → name 和 account 都要更新）
          userStore.updateLocalUserInfo({
            name: profileForm.userName,
            account: profileForm.userName,
            avatar: profileForm.avatar,
          })
        }
      } finally {
        profileLoading.value = false
      }
    }

    // 头像上传成功回调
    const handleAvatarChange = (image: { url: string }) => {
      profileForm.avatar = image.url
    }

    // ---- 修改密码 表单 ----
    const pwdForm = reactive({
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    })
    const pwdLoading = ref(false)

    const handleChangePassword = async () => {
      if (!pwdForm.oldPassword) { message.warning('请输入当前密码'); return }
      if (!pwdForm.newPassword) { message.warning('请输入新密码'); return }
      if (pwdForm.newPassword.length < 6) { message.warning('新密码至少6位'); return }
      if (pwdForm.newPassword !== pwdForm.confirmPassword) { message.warning('两次输入的新密码不一致'); return }

      pwdLoading.value = true
      try {
        const result = await reqResolve(
          $changePassword({
            oldPassword: pwdForm.oldPassword,
            newPassword: pwdForm.newPassword,
          })
        ).reqToast({ successMsg: '密码已修改，请重新登录', errorMsg: '修改密码失败' })
        if (result?.isSuccess()) {
          // 2 秒后自动退出登录
          setTimeout(() => {
            userStore.logout()
          }, 2000)
        }
      } finally {
        pwdLoading.value = false
      }
    }

    // ---- GitHub 安全绑定 ----
    const bindStatus = reactive({ bound: false, githubLogin: '' as string | null, loading: true })
    const syncProfile = ref(true)
    const bindLoading = ref(false)
    const unbindLoading = ref(false)

    const fetchBindStatus = async () => {
      try {
        const result = await reqResolve(
          request({ url: '/api/auth/github/bind-status', method: 'get' })
        ).reqToast({ showSuccess: false, errorMsg: '获取绑定状态失败' })
        const data = result?.getData()
        bindStatus.bound = !!data?.bound
        bindStatus.githubLogin = data?.githubLogin ?? null
      } finally {
        bindStatus.loading = false
      }
    }

    // 整页跳 GitHub 授权（与登录同链路）；绑定态由服务端写入 state，回调后 302 回首页带 github_bind=ok
    const handleBindGithub = async () => {
      bindLoading.value = true
      try {
        const result = await reqResolve(
          request({ url: '/api/auth/github/bind', method: 'post', params: { syncProfile: syncProfile.value } })
        ).reqToast({ showSuccess: false, errorMsg: '发起绑定失败' })
        const authorizeUrl = result?.getData()?.authorizeUrl
        if (authorizeUrl) window.location.href = authorizeUrl
      } finally {
        bindLoading.value = false
      }
    }

    const handleUnbindGithub = () => {
      Modal.confirm({
        title: '解绑 GitHub 账号',
        content: `解绑后将无法使用 GitHub 快捷登录本账号（${bindStatus.githubLogin || ''}）。确认解绑？`,
        onOk: async () => {
          unbindLoading.value = true
          try {
            const result = await reqResolve(
              request({ url: '/api/auth/github/bind', method: 'delete' })
            ).reqToast({ successMsg: '已解绑', errorMsg: '解绑失败' })
            if (result?.isSuccess()) {
              bindStatus.bound = false
              bindStatus.githubLogin = null
            }
          } finally {
            unbindLoading.value = false
          }
        }
      })
    }

    // 渲染
  return () => (
    <div class="account-profile-page account-profile">
        {pageLoading.value ? (
          <div class="account-profile__loading"><Spin /></div>
        ) : (
          <Tabs v-model:activeKey={activeTab.value} class="account-profile__tabs">
            <TabPane key="basic" tab="基本信息">
              <div class="account-profile__section">
                {/* 头像 */}
                <div class="account-profile__avatar-row">
                  <div class="account-profile__avatar-label">头像</div>
                  <div class="account-profile__avatar-value">
                    <img
                      class="account-profile__avatar-img"
                      src={resolveAvatarSrc(profileForm.avatar)}
                      alt="头像"
                    />
                    <div class="account-profile__avatar-upload">
                      <LegoImageUploader
                        src={resolveAvatarSrc(profileForm.avatar)}
                        type="image"
                        onChange={handleAvatarChange}
                      />
                    </div>
                  </div>
                </div>

                {/* 账号（只读） */}
                <div class="account-profile__row">
                  <label class="account-profile__label">账号</label>
                  <span class="account-profile__value--readonly">{userStore.userInfo?.account}</span>
                </div>

                {/* 昵称（= userName） */}
                <div class="account-profile__row">
                  <label class="account-profile__label">昵称</label>
                  <Input
                    class="account-profile__input"
                    value={profileForm.userName}
                    onUpdate:value={(v: string) => (profileForm.userName = v)}
                    placeholder="修改后同时更新登录账号"
                  />
                </div>

                {/* 手机号（只读） */}
                <div class="account-profile__row">
                  <label class="account-profile__label">手机号</label>
                  <span class="account-profile__value--readonly">{userStore.userInfo?.phone || '未绑定'}</span>
                </div>

                {/* 邮箱 */}
                <div class="account-profile__row">
                  <label class="account-profile__label">邮箱</label>
                  <Input
                    class="account-profile__input"
                    value={profileForm.email}
                    onUpdate:value={(v: string) => (profileForm.email = v)}
                    placeholder="请输入邮箱"
                  />
                </div>

                {/* 保存按钮 */}
                <div class="account-profile__actions">
                  <Button
                    type="primary"
                    loading={profileLoading.value}
                    onClick={handleSaveProfile}
                  >
                    保 存
                  </Button>
                </div>
              </div>
            </TabPane>

            <TabPane key="password" tab="修改密码">
              <div class="account-profile__section">
                <div class="account-profile__row">
                  <label class="account-profile__label">当前密码</label>
                  <Input
                    class="account-profile__input"
                    type="password"
                    value={pwdForm.oldPassword}
                    onUpdate:value={(v: string) => (pwdForm.oldPassword = v)}
                    placeholder="请输入当前密码"
                  />
                </div>
                <div class="account-profile__row">
                  <label class="account-profile__label">新密码</label>
                  <Input
                    class="account-profile__input"
                    type="password"
                    value={pwdForm.newPassword}
                    onUpdate:value={(v: string) => (pwdForm.newPassword = v)}
                    placeholder="请输入新密码（至少6位）"
                  />
                </div>
                <div class="account-profile__row">
                  <label class="account-profile__label">确认新密码</label>
                  <Input
                    class="account-profile__input"
                    type="password"
                    value={pwdForm.confirmPassword}
                    onUpdate:value={(v: string) => (pwdForm.confirmPassword = v)}
                    placeholder="请再次输入新密码"
                  />
                </div>
                <div class="account-profile__actions">
                  <Button
                    type="primary"
                    loading={pwdLoading.value}
                    onClick={handleChangePassword}
                  >
                    确认修改
                  </Button>
                </div>
              </div>
            </TabPane>
            <TabPane key="bind" tab="安全绑定">
              <div class="account-profile__section">
                {bindStatus.loading ? (
                  <div class="account-profile__loading"><Spin /></div>
                ) : bindStatus.bound ? (
                  <>
                    <div class="account-profile__row">
                      <label class="account-profile__label">GitHub</label>
                      <span class="account-profile__value--readonly">{bindStatus.githubLogin || '已绑定'}</span>
                    </div>
                    <div class="account-profile__actions">
                      <Button danger loading={unbindLoading.value} onClick={handleUnbindGithub}>
                        解绑
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div class="account-profile__row">
                      <label class="account-profile__label">GitHub</label>
                      <span class="account-profile__value--readonly">未绑定</span>
                    </div>
                    <div class="account-profile__row">
                      <label class="account-profile__label">同步资料</label>
                      <div class="account-profile__bind-sync">
                        <Switch
                          checked={syncProfile.value}
                          onChange={(checked: boolean) => (syncProfile.value = checked)}
                        />
                        <span class="account-profile__bind-sync-tip">绑定后使用 GitHub 头像和邮箱覆盖本账号（不影响昵称与密码）</span>
                      </div>
                    </div>
                    <div class="account-profile__actions">
                      <Button type="primary" loading={bindLoading.value} onClick={handleBindGithub}>
                        绑定 GitHub
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </TabPane>
          </Tabs>
        )}
      </div>
    )
  }
})
