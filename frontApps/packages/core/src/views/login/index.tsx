import { computed, defineComponent, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { Button, Empty, Icon, Input, message, Spin, RainbowButton } from '@pkg/ui'
import './style.scss'
import { useRouter } from 'vue-router'
import md5 from 'blueimp-md5'
import {
  authMerchantDirect,
  authMessageCode,
  authMessageCodeThenChooseMerchant,
  type IAuthMerchant,
  loginByAccountAndPassword,
  registerUser,
  resetPasswordRequest,
  sendMessageCode
} from '../../api/login'
import { useRequestErrorMessage } from '../../hooks/useRequestErrorMessage'
import test from '../../utils/test'
import useAppStore from '../../stores/app'
import useUserStore from '../../stores/user'
import { isDev } from '@pkg/utils'
import { LOGIN_IDENTITY } from '@pkg/config'

export default defineComponent({
  name: 'LegoLoginPage',
  setup() {
    const router = useRouter()
    const appStore = useAppStore()

    const userStore = useUserStore()

    const isDevEnv = import.meta.env.DEV
    const scope = computed(() => {
      const fromStore = appStore.scope
      if (fromStore) return fromStore
      return localStorage.getItem('scope') || 'cs'
    })

    /** 标记本轮是否已经处理过登录成功,避免 onAuthResolve 内部多次触发跳转 */
    let loginSuccessHandled = false

    const onLoginSuccess = () => {
      if (loginSuccessHandled) return
      loginSuccessHandled = true
      if (isDevEnv) {
        console.log('[Login] onLoginSuccess -> router.replace("/")')
      }
      router.replace('/')
    }
    const state = reactive({
      type: 'pwd' as 'pwd' | 'sms' | 'resetPassword' | 'merchant' | 'register',
      mobile: localStorage.getItem('Last-Login-Mobile') || '',
      code: '',
      smsId: '',
      account: '',
      password: '',
      newPassword: '',
      regUserName: '',
      regEmail: '',
      regPassword: '',
      countDown: 0,
      proclaimed: false,
      loading: false,
      smsLoading: false,
      loginMethod: 'userName' as 'userName'
    })

    // 商户选择列表,提前声明以便 handleLogin 引用
    const merchantList = ref<IAuthMerchant[]>([])

    const countdownRef = ref(0)
    let countdownTimer: NodeJS.Timeout

    const countdown = () => {
      countdownRef.value--
      if (countdownRef.value > 0) {
        countdownTimer = setTimeout(countdown, 1000)
      }
    }

    onBeforeUnmount(() => {
      clearTimeout(countdownTimer)
    })

    // 调试：确认背景和容器挂载状态
    onMounted(() => {
      document.querySelector('.login-page')
              .addEventListener('pointermove', (e) => {
                const { currentTarget: el, clientX: x, clientY: y } = e
                const { top: t, left: l, width: w, height: h } = el.getBoundingClientRect()
                el.style.setProperty('--posX', x - l - w / 2)
                el.style.setProperty('--posY', y - t - h / 2)
              })
    })

    const handleLogin = () => {
      // 没有输入账号和手机号,则判断是不是测试环境,因为目前测试环境没有接口的
      if (!state.account && !state.mobile) {
        const ok = isDev(() => {
          if (isDevEnv) {
            console.log('[Login] dev env: inject test userInfo')
          }

          // 直接写入用户信息，触发登录后的流程（仅测试/开发环境）
          userStore.userInfo = {
            account: 'tester',
            avatar: null,
            id: 'U-DEV-10086',
            name: '测试用户',
            phone: '13800000000',
            realName: '测式',
            status: 1
          } as any
          localStorage.setItem(LOGIN_IDENTITY, 'dev-token')

          message.success('测试环境登录成功')
          // 与正式流程保持一致,统一跳首页 '/'
          onLoginSuccess()
          return true
        })
        if (ok === true) {
          return
        }
        return
      }

      // STEP 注册
      if (state.type === 'register') {
        const { regUserName, regEmail, regPassword } = state
        if (!regUserName) {
          return message.error('请输入用户名')
        }
        if (!regEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail)) {
          return message.error('请输入有效的邮箱地址')
        }
        if (!regPassword || regPassword.length < 6) {
          return message.error('密码至少6位')
        }
        const loading = message.loading('注册中...')
        registerUser({ userName: regUserName, email: regEmail, password: regPassword })
          .then((re: any) => {
            if (re.success) {
              message.success('注册成功，请登录')
              state.type = 'pwd'
              state.account = regUserName
            } else {
              useRequestErrorMessage(re)
            }
          })
          .catch((e) => {
            useRequestErrorMessage(e)
          })
          .finally(() => {
            loading()
          })

        // STEP 密码登录
      } else if (state.type === 'pwd') {
        const { account, password } = state
        if (!account || !password) {
          return message.error('请输入账号和密码')
        }
        const loading = message.loading('登录中...')

        // 当前仅启用用户名+密码登录方式
        const loginData: any = {
          userName: account,
          password: password // 直接传明文，由后端统一处理加密和校验
        }

        loginByAccountAndPassword(loginData)
          .then((re) => {
            if (re.success) {
              const d: any = re.data
              // 新后端：直接返回登录 token / 用户信息，直接跳首页
              if (d && (d.token || (d.access_token && d.token_type))) {
                const payload = d.token
                  ? { token_type: d.token_type || 'Bearer', access_token: d.token, userInfo: d.userInfo }
                  : d
                void onAuthResolve(payload)
                return
              }
              // 检查 data 是否是商户列表数组
              if (Array.isArray(d) && d.length > 0) {
                // 旧流程：需要选择商户
                merchantList.value = d
                state.type = 'merchant'
                // 只有一个商户，自动触发选择
                if (merchantList.value.length === 1) {
                  onMerchantChoose(0)
                }
              } else if (d === null || d === undefined) {
                // 登录失败但后端返回了 success=true，提示错误信息
                message.error(re.msg || '登录失败，请检查用户名和密码')
              }
            } else {
              useRequestErrorMessage(re)
            }
          })
          .catch((e) => {
            useRequestErrorMessage(e)
          })
          .finally(() => {
            loading()
          })

        // STEP 重置密码
      } else if (state.type === 'resetPassword') {
        if (!test.mobile(state.account)) {
          return message.error('请输入11位数手机号码')
        }
        if (!test.code(state.code)) {
          return message.error('请输入6位数验证码')
        }
        if (!state.newPassword) {
          return message.error('请输入新密码')
        }
        // 请求
        state.loading = true
        resetPasswordRequest({
          mobile: state.account,
          smsId: state.smsId,
          code: state.code,
          newPassword: md5(state.newPassword)
        })
          .then((res: any) => {
            state.loading = false
            if (res.success) {
              message.success(res.msg || '密码重置成功')
              state.type = 'pwd'
            } else {
              useRequestErrorMessage(res)
            }
          })
          .catch((e) => {
            state.loading = false
            useRequestErrorMessage(e)
          })
      } else if (state.type === 'sms') {
        if (!test.mobile(state.mobile)) {
          return message.error('请输入11位数手机号码')
        }
        if (!test.code(state.code)) {
          return message.error('请输入6位数验证码')
        }
        state.loading = true

        if (scope.value === 'su') {
          return authMessageCode({
            scope: scope.value,
            phone: state.mobile,
            smsId: state.smsId,
            code: state.code
          })
            .then(async (res) => {
              await onAuthResolve(res)
            })
            .catch((err) => {
              useRequestErrorMessage(err, '短信登录失败')
            })
            .finally(() => {
              state.loading = false
              state.code = ''
              state.smsId = ''
            })
        }

        authMessageCodeThenChooseMerchant({
          scope: scope.value,
          phone: state.mobile,
          smsId: state.smsId,
          code: state.code
        })
          .then((res: any) => {
            if (!res.success) {
              useRequestErrorMessage(res)
              return
            }
            merchantList.value = Array.isArray(res.data) ? res.data : []
            state.type = 'merchant'

            // 只有一个商户，自动触发选择
            if (merchantList.value.length === 1) {
              onMerchantChoose(0)
            }
          })
          .catch((err) => {
            useRequestErrorMessage(err, '短信登录失败')
          })
          .finally(() => {
            state.loading = false
            state.code = ''
            state.smsId = ''
          })
      }
    }

    const onAuthResolve = async (res: any) => {
      if (isDevEnv) {
        console.log('[Login] onAuthResolve, res.data =', res?.data ?? res)
      }
      const token = res?.access_token
        ? res.access_token
        : res?.token
          ? res.token
          : ''
      if (token) {
        localStorage.setItem(LOGIN_IDENTITY, token)
      }
      // 仅在短信登录场景下保存"上次登录手机号",密码登录无手机号
      if (state.mobile && test.mobile(state.mobile)) {
        localStorage.setItem('Last-Login-Mobile', state.mobile)
      }
      countdownRef.value = 0
      clearTimeout(countdownTimer)
      message.success('登录成功')
      if (res?.userInfo) {
        // 如果后端已返回用户信息，则直接写入，避免额外请求
        // 转换字段名以匹配前端使用的格式
        const userInfo = res.userInfo
        const formattedUserInfo = {
          id: userInfo.id,
          name: userInfo.userName || userInfo.name,
          avatar: userInfo.avatar,
          phone: userInfo.phoneNumber || userInfo.phone,
          account: userInfo.userName || userInfo.account,
          realName: userInfo.realName || null,
          status: userInfo.status
        }
        if (isDevEnv) {
          console.log('[Login] set userInfo from res.userInfo:', formattedUserInfo)
        }
        ;(userStore as any).userInfo = formattedUserInfo

        // 同时保存到 localStorage 供 authStore 使用（admin 应用的 MainLayout 依赖 authStore）
        const authUserInfo = {
          id: userInfo.id,
          userName: userInfo.userName || userInfo.name || '',
          avatar: userInfo.avatar || null
        }
        localStorage.setItem('USER_INFO', JSON.stringify(authUserInfo))
        if (isDevEnv) {
          console.log('[Login] saved USER_INFO to localStorage:', authUserInfo)
        }
      } else {
        // 等待获取用户信息完成后再跳转，确保页面能正确显示用户信息
        if (isDevEnv) {
          console.log('[Login] no res.userInfo, call getUserInfo()')
        }
        await userStore.getUserInfo()
      }
      onLoginSuccess()
    }

    const sms = () => {
      if (state.smsLoading || countdownRef.value > 0) {
        return false
      }
      // 发送前校验手机号,避免无效请求
      const phone = state.type === 'resetPassword' ? state.account : state.mobile
      if (!test.mobile(phone)) {
        message.error('请输入正确的11位手机号码')
        return false
      }
      state.smsLoading = true
      sendMessageCode(phone)
        .then((res: any) => {
          // 与项目其他接口保持一致,统一用 res.success 判断
          if (!res?.success) {
            useRequestErrorMessage(res, '验证码发送失败')
            return
          }
          message.success(res.msg || res.data?.msg || '验证码发送成功，请留意短信')
          state.smsId = res.data?.id ?? res.data?.smsId ?? ''
          countdownRef.value = 60
          countdown()
        })
        .catch((err) => {
          useRequestErrorMessage(err, '验证码发送失败')
        })
        .finally(() => {
          state.smsLoading = false
        })
    }

    const Sms = () => {
      return (
        <form
          class="login-form-inner"
          onSubmit={(e) => {
            e.preventDefault()
            handleLogin()
          }}
        >
          <div class="main-title">手机短信登录</div>
          <Input
            class="ipt"
            maxlength={11}
            placeholder="请输入手机号"
            modelValue={state.mobile}
            onUpdate:modelValue={(v) => (state.mobile = v as string)}
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入验证码"
            maxlength={6}
            modelValue={state.code}
            onUpdate:modelValue={(v) => (state.code = v as string)}
            suffix={
              <div class={['sms-btn clickable', countdownRef.value > 0 && '--disabled']} onClick={sms}>
                {countdownRef.value > 0 ? `${countdownRef.value}s` : state.smsLoading ? <Spin/> : '发送'}
              </div>
            }
          ></Input>
          <RainbowButton class="primary-btn" loading={state.loading} htmlType="submit">
            登录
          </RainbowButton>
          <div class="toggle-type clickable" onClick={() => (state.type = 'pwd')}>
          </div>
        </form>
      )
    }

    const Pwd = () => {
      return (
        <form
          class="login-form-inner"
          onSubmit={(e) => {
            e.preventDefault()
            handleLogin()
          }}
        >
          <Input
            class="ipt"
            placeholder="请输入用户名"
            modelValue={state.account}
            onUpdate:modelValue={(v) => (state.account = v as string)}
          ></Input>
          <div class="ipt-wrap">
            {state.proclaimed ? (
              <Input
                class="ipt"
                placeholder="请输入密码"
                modelValue={state.password}
                onUpdate:modelValue={(v) => (state.password = v as string)}
                suffix={
                  <div class="suffix-icon" onClick={() => (state.proclaimed = false)}>
                    <Icon name="preview"></Icon>
                  </div>
                }
              ></Input>
            ) : (
              <Input
                class="ipt"
                type="password"
                placeholder="请输入密码"
                modelValue={state.password}
                onUpdate:modelValue={(v) => (state.password = v as string)}
                suffix={
                  <div class="suffix-icon" onClick={() => (state.proclaimed = true)}>
                    <Icon name="preview-close"></Icon>
                  </div>
                }
              ></Input>
            )}
          </div>

          <Button
            class="primary-btn"
            type="primary"
            loading={state.loading} htmlType="submit">
            登录
          </Button>
          <div class="login-page-bottom-limit">
            <a onClick={() => (state.type = 'register')}>没有账号？去注册</a>
          </div>
        </form>
      )
    }

    const isMerchantAuthLoading = ref(false)

    const onMerchantChoose = (index: number) => {
      const target = merchantList.value[index]
      isMerchantAuthLoading.value = true
      authMerchantDirect({
        token: target.directToken,
        scope: scope.value
      })
        .then(async (res) => {
          await onAuthResolve(res)
        })
        .catch((err) => {
          useRequestErrorMessage(err, '商户登录失败')
        })
        .finally(() => {
          isMerchantAuthLoading.value = false
        })
    }

    const MerchantChoose = () => {
      return (
        <div class="login-merchant">
          <Spin spinning={isMerchantAuthLoading.value}>
            <div class="login-merchant__title">
              <span>请选择商户账号</span>
              <a
                class="login-merchant__relogin"
                onClick={() => {
                  state.type = 'sms'
                }}
              >
                重新登录
                <Icon name="right"/>
              </a>
            </div>
            <div class="login-merchant__list ui-scrollbar">
              {merchantList.value.length === 0 && <Empty className="login-merchant__empty" description="无可登录的商户账号"/>}
              {merchantList.value.map((item, index) => {
                return (
                  <div
                    class="login-merchant__item clickable"
                    onClick={() => {
                      onMerchantChoose(index)
                    }}
                  >
                    <div
                      class="login-merchant__avatar"
                      style={{ backgroundImage: `url(${item.logoImgUri})` }}
                    ></div>
                    <div class="login-merchant__info">
                      <div class="login-merchant__name">{item.name}</div>
                      <div class="login-merchant__company">{item.companyName}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          </Spin>
        </div>
      )
    }

    const ResetPassword = () => {
      return (
        <form
          class="login-form-inner"
          onSubmit={(e) => {
            e.preventDefault()
            handleLogin()
          }}
        >
          <div class="main-title">忘记密码</div>
          <Input
            class="ipt"
            placeholder="请输入手机号"
            modelValue={state.account}
            onUpdate:modelValue={(v) => (state.account = v as string)}
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入验证码"
            maxlength={6}
            modelValue={state.code}
            onUpdate:modelValue={(v) => (state.code = v as string)}
            suffix={
              <div class={['sms-btn clickable', countdownRef.value > 0 && '--disabled']} onClick={sms}>
                {countdownRef.value > 0 ? `${countdownRef.value}s` : state.smsLoading ? <Spin/> : '发送'}
              </div>
            }
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入新密码"
            type={state.proclaimed ? 'text' : 'password'}
            modelValue={state.newPassword}
            onUpdate:modelValue={(v) => (state.newPassword = v as string)}
            suffix={
              <div class="suffix-icon" onClick={() => (state.proclaimed = !state.proclaimed)}>
                <Icon name={state.proclaimed ? 'preview' : 'preview-close'}></Icon>
              </div>
            }
          ></Input>
          <RainbowButton class="primary-btn" loading={state.loading} htmlType="submit">
            重置密码
          </RainbowButton>
          <div class="toggle-type clickable" onClick={() => (state.type = 'pwd')}>
            返回
          </div>
        </form>
      )
    }

    const Register = () => {
      return (
        <form
          class="login-form-inner"
          onSubmit={(e) => {
            e.preventDefault()
            handleLogin()
          }}
        >
          <div class="main-title">注册账号</div>
          <Input
            class="ipt"
            placeholder="请输入用户名"
            modelValue={state.regUserName}
            onUpdate:modelValue={(v) => (state.regUserName = v as string)}
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入邮箱"
            modelValue={state.regEmail}
            onUpdate:modelValue={(v) => (state.regEmail = v as string)}
          ></Input>
          <div class="ipt-wrap">
            {state.proclaimed ? (
              <Input
                class="ipt"
                placeholder="请输入密码（至少6位）"
                modelValue={state.regPassword}
                onUpdate:modelValue={(v) => (state.regPassword = v as string)}
                suffix={
                  <div class="suffix-icon" onClick={() => (state.proclaimed = false)}>
                    <Icon name="preview"></Icon>
                  </div>
                }
              ></Input>
            ) : (
              <Input
                class="ipt"
                type="password"
                placeholder="请输入密码（至少6位）"
                modelValue={state.regPassword}
                onUpdate:modelValue={(v) => (state.regPassword = v as string)}
                suffix={
                  <div class="suffix-icon" onClick={() => (state.proclaimed = true)}>
                    <Icon name="preview-close"></Icon>
                  </div>
                }
              ></Input>
            )}
          </div>
          <Button
            class="primary-btn"
            type="primary"
            loading={state.loading}
            htmlType="submit"
          >
            注册
          </Button>
          <div class="login-page-bottom-limit">
            <a onClick={() => (state.type = 'pwd')}>已有账号？去登录</a>
          </div>
        </form>
      )
    }

    return () => {
      return (
        <div class="login-page">
          {/* 背景动效 */}
          <div class="login-bg" aria-hidden="true">
            {/* 流动光晕色块 */}
            <div class="blob blob--blue"></div>
            <div class="blob blob--pink"></div>
            <div class="blob blob--teal"></div>
            <div class="blob blob--violet"></div>
            <div class="blob blob--amber"></div>
            {/* 极光流光带 */}
            <div class="aurora aurora--1"></div>
            <div class="aurora aurora--2"></div>
            {/* 网格 + 噪点叠加 */}
            <div class="grid-mesh"></div>
            <div class="noise-veil"></div>
          </div>
          {/* @ts-ignore */}
          <div
            class="login-box"
            theme="light"
          >
            {(() => {
              /* render login form by type */
              if (state.type === 'resetPassword') return ResetPassword()
              if (state.type === 'merchant') return MerchantChoose()
              if (state.type === 'pwd') return Pwd()
              if (state.type === 'register') return Register()
              return Sms()
            })()}
          </div>
        </div>
      )
    }
  }
})