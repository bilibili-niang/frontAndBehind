import { defineComponent, onMounted, reactive, ref } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import { Button, Input, message, Tabs, TabPane, Spin, Select, SelectOption } from '@pkg/ui'
import useUserStore from '@pkg/core/src/stores/user'
import { $accountUpdate, $accountDetail, $changePassword } from '@pkg/core/src/api/account'
import { reqResolve } from '@pkg/utils'
import LegoImageUploader from '@pkg/core/src/components/image-uploader'
import defaultAvatar from '@pkg/core/src/assets/default-avatar.svg'
import request from '@pkg/core/src/api/request'
import './style.scss'

export const routeMeta: RouteMeta = {
  title: '账号设置',
  order: 98,
  hideInMenu: true,
}

export default defineComponent({
  name: 'AccountProfile',
  setup() {
    const userStore = useUserStore()
    const activeTab = ref('basic')

    // ---- 基本信息 ----
    const profileForm = reactive({
      userName: '',
      email: '',
      avatar: '' as string | null,
    })
    const profileLoading = ref(false)
    const pageLoading = ref(true)

    // ---- 基础资料 ----
    const extraForm = reactive({
      gender: '保密' as '男' | '女' | '保密',
      birthday: '' as string,
      region: '' as string,
    })
    const extraLoading = ref(false)

    // ---- 修改密码 ----
    const pwdForm = reactive({
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    })
    const pwdLoading = ref(false)

    // ---- 登录设备 ----
    const deviceList = ref<any[]>([])
    const deviceLoading = ref(false)

    // ---- 偏好设置 ----
    const prefForm = reactive({
      language: 'zh-CN',
      timezone: 'Asia/Shanghai',
    })
    const prefLoading = ref(false)

    const initFormData = async () => {
      console.log('[Profile] initFormData, userInfo:', JSON.stringify(userStore.userInfo))
      if (userStore.userInfo) {
        profileForm.userName = userStore.userInfo.name || ''
        profileForm.avatar = userStore.userInfo.avatar
      }
      if (userStore.userInfo?.id) {
        try {
          const detail: any = await $accountDetail(userStore.userInfo.id)
          console.log('[Profile] accountDetail response:', JSON.stringify(detail))
          const userData = detail.data || detail
          profileForm.email = userData.email || ''
          if (userData.gender) extraForm.gender = userData.gender
          if (userData.birthday) extraForm.birthday = userData.birthday
          if (userData.region) extraForm.region = userData.region
        } catch {
          // email 获取失败不影响页面展示
        }
      }
      console.log('[Profile] initFormData done, profileForm:', JSON.stringify(profileForm))
      pageLoading.value = false
    }

    onMounted(() => {
      if (!userStore.userInfo) {
        userStore.getUserInfo().finally(() => initFormData())
      } else {
        initFormData()
      }
    })

    // ---- 保存基本信息 ----
    const handleSaveProfile = async () => {
      if (!userStore.userInfo?.id) return
      console.log('[Profile] handleSaveProfile called, sending:', {
        userName: profileForm.userName,
        email: profileForm.email,
        avatar: profileForm.avatar,
      })
      profileLoading.value = true
      try {
        const result = await reqResolve(
          $accountUpdate(userStore.userInfo.id, {
            userName: profileForm.userName || undefined,
            email: profileForm.email || undefined,
            avatar: profileForm.avatar || undefined,
          })
        ).reqToast({ successMsg: '保存成功', errorMsg: '保存失败' })
        console.log('[Profile] save result:', result?.isSuccess())
        if (result?.isSuccess()) {
          userStore.updateLocalUserInfo({
            name: profileForm.userName,
            account: profileForm.userName,
            avatar: profileForm.avatar,
          })
          console.log('[Profile] local user info updated')
        }
      } catch (e) {
        console.error('[Profile] save error:', e)
      } finally {
        profileLoading.value = false
      }
    }

    // ---- 保存基础资料 ----
    const handleSaveExtra = async () => {
      if (!userStore.userInfo?.id) return
      extraLoading.value = true
      try {
        await reqResolve(
          $accountUpdate(userStore.userInfo.id, {
            // 后端 $accountUpdate 当前不接这些字段，但保留扩展点
            ...(extraForm as any),
          })
        ).reqToast({ successMsg: '保存成功', errorMsg: '保存失败' })
      } catch {
        // 错误由 reqToast 处理
      } finally {
        extraLoading.value = false
      }
    }

    // ---- 修改密码 ----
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
          setTimeout(() => { userStore.logout() }, 2000)
        }
      } finally {
        pwdLoading.value = false
      }
    }

    // ---- 加载登录设备 ----
    const loadDevices = async () => {
      deviceLoading.value = true
      try {
        const res: any = await request({ url: '/api/user/devices', method: 'get' })
        deviceList.value = Array.isArray(res) ? res : (res?.records || res?.data || [])
      } catch {
        deviceList.value = []
      } finally {
        deviceLoading.value = false
      }
    }

    const onTabChange = (key: string) => {
      if (key === 'devices' && deviceList.value.length === 0) {
        loadDevices()
      }
    }

    // ---- 踢出设备 ----
    const handleKickDevice = async (deviceId: string) => {
      try {
        await request({ url: `/api/user/devices/${deviceId}`, method: 'delete' })
        message.success('已踢出该设备')
        loadDevices()
      } catch {
        message.error('踢出失败')
      }
    }

    // ---- 保存偏好 ----
    const handleSavePref = async () => {
      prefLoading.value = true
      try {
        localStorage.setItem('user-pref', JSON.stringify(prefForm))
        message.success('偏好已保存')
      } finally {
        prefLoading.value = false
      }
    }

    // 初始化偏好
    try {
      const saved = JSON.parse(localStorage.getItem('user-pref') || '{}')
      if (saved.language) prefForm.language = saved.language
      if (saved.timezone) prefForm.timezone = saved.timezone
    } catch {
      // 忽略
    }

    const handleAvatarChange = (image: { url: string }) => {
      console.log('[Profile] handleAvatarChange called, image:', JSON.stringify(image))
      profileForm.avatar = image.url
      console.log('[Profile] profileForm.avatar now:', profileForm.avatar)
    }

    return () => (
      <div class="account-profile-page">
        {pageLoading.value ? (
          <div class="account-profile__loading"><Spin /></div>
        ) : (
          <Tabs
            activeKey={activeTab.value}
            class="account-profile__tabs"
            onUpdate:activeKey={(k: string) => {
              activeTab.value = k
              onTabChange(k)
            }}
          >
            {/* Tab 1: 基本信息 */}
            <TabPane key="basic" tab="基本信息">
              <div class="account-profile__section">
                <div class="account-profile__avatar-row">
                  <div class="account-profile__avatar-label">头像</div>
                  <div class="account-profile__avatar-value">
                    <img
                      class="account-profile__avatar-img"
                      src={profileForm.avatar || defaultAvatar}
                      alt="头像"
                      style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                    <div class="account-profile__avatar-upload">
                      <LegoImageUploader
                        src={profileForm.avatar || ''}
                        type="image"
                        onChange={handleAvatarChange}
                      />
                    </div>
                  </div>
                </div>

                <div class="account-profile__row">
                  <label class="account-profile__label">账号</label>
                  <span class="account-profile__value--readonly">{userStore.userInfo?.account}</span>
                </div>

                <div class="account-profile__row">
                  <label class="account-profile__label">昵称</label>
                  <Input
                    class="account-profile__input"
                    value={profileForm.userName}
                    onUpdate:value={(v: string) => (profileForm.userName = v)}
                    placeholder="修改后同时更新登录账号"
                  />
                </div>

                <div class="account-profile__row">
                  <label class="account-profile__label">手机号</label>
                  <span class={['account-profile__value--readonly', !userStore.userInfo?.phone && 'is-warning']}>
                    {userStore.userInfo?.phone || '未绑定'}
                  </span>
                  <span class="account-profile__value--action">去绑定</span>
                </div>

                <div class="account-profile__row">
                  <label class="account-profile__label">邮箱</label>
                  <Input
                    class="account-profile__input"
                    value={profileForm.email}
                    onUpdate:value={(v: string) => (profileForm.email = v)}
                    placeholder="请输入邮箱"
                  />
                </div>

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

            {/* Tab 2: 基础资料 */}
            <TabPane key="extra" tab="基础资料">
              <div class="account-profile__section">
                <div class="account-profile__profile-grid">
                  <div class="account-profile__row">
                    <label class="account-profile__label">性别</label>
                    <Select
                      class="account-profile__input"
                      value={extraForm.gender}
                      onUpdate:value={(v: string) => (extraForm.gender = v as any)}
                    >
                      <SelectOption value="保密">保密</SelectOption>
                      <SelectOption value="男">男</SelectOption>
                      <SelectOption value="女">女</SelectOption>
                    </Select>
                  </div>
                  <div class="account-profile__row">
                    <label class="account-profile__label">生日</label>
                    <Input
                      class="account-profile__input"
                      type="date"
                      value={extraForm.birthday}
                      onUpdate:value={(v: string) => (extraForm.birthday = v)}
                    />
                  </div>
                </div>
                <div class="account-profile__row">
                  <label class="account-profile__label">所在地</label>
                  <Input
                    class="account-profile__input"
                    value={extraForm.region}
                    onUpdate:value={(v: string) => (extraForm.region = v)}
                    placeholder="如：北京市-朝阳区"
                  />
                </div>
                <div class="account-profile__actions">
                  <Button
                    type="primary"
                    loading={extraLoading.value}
                    onClick={handleSaveExtra}
                  >
                    保 存
                  </Button>
                </div>
              </div>
            </TabPane>

            {/* Tab 3: 修改密码 */}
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

            {/* Tab 4: 登录设备 */}
            <TabPane key="devices" tab="登录设备">
              <div class="account-profile__section">
                {deviceLoading.value ? (
                  <div class="account-profile__loading"><Spin /></div>
                ) : deviceList.value.length === 0 ? (
                  <div class="account-profile__value--readonly">暂无登录设备记录</div>
                ) : (
                  <div class="account-profile__device-list">
                    {deviceList.value.map((d: any) => (
                      <div key={d.id} class="account-profile__device-item">
                        <div class="account-profile__device-icon">🖥</div>
                        <div class="account-profile__device-info">
                          <div class="account-profile__device-name">
                            {d.deviceName || d.os || '未知设备'}
                            {d.isCurrent && <span class="account-profile__device-current">本机</span>}
                          </div>
                          <div class="account-profile__device-meta">
                            {d.os} · {d.browser} · {d.ip} · {d.location || '未知位置'}
                          </div>
                          <div class="account-profile__device-meta">
                            最后活跃：{d.lastActiveAt ? new Date(d.lastActiveAt).toLocaleString('zh-CN') : '—'}
                          </div>
                        </div>
                        {!d.isCurrent && (
                          <Button
                            size="small"
                            type="danger"
                            onClick={() => handleKickDevice(d.id)}
                          >
                            踢下线
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabPane>

            {/* Tab 5: 偏好设置 */}
            <TabPane key="pref" tab="偏好设置">
              <div class="account-profile__section">
                <div class="account-profile__pref-item">
                  <label class="account-profile__pref-label">语言</label>
                  <Select
                    class="account-profile__pref-control"
                    value={prefForm.language}
                    onUpdate:value={(v: string) => (prefForm.language = v)}
                  >
                    <SelectOption value="zh-CN">简体中文</SelectOption>
                    <SelectOption value="en-US">English</SelectOption>
                  </Select>
                </div>
                <div class="account-profile__pref-item">
                  <label class="account-profile__pref-label">时区</label>
                  <Select
                    class="account-profile__pref-control"
                    value={prefForm.timezone}
                    onUpdate:value={(v: string) => (prefForm.timezone = v)}
                  >
                    <SelectOption value="Asia/Shanghai">亚洲/上海 (UTC+8)</SelectOption>
                    <SelectOption value="Asia/Tokyo">亚洲/东京 (UTC+9)</SelectOption>
                    <SelectOption value="America/New_York">美国/纽约 (UTC-5)</SelectOption>
                    <SelectOption value="Europe/London">欧洲/伦敦 (UTC+0)</SelectOption>
                  </Select>
                </div>
                <div class="account-profile__actions">
                  <Button
                    type="primary"
                    loading={prefLoading.value}
                    onClick={handleSavePref}
                  >
                    保 存
                  </Button>
                </div>
              </div>
            </TabPane>
          </Tabs>
        )}
      </div>
    )
  }
})
