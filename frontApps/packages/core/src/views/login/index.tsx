import { computed, defineComponent, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Button, Empty, Icon, Input, message, Spin, Radio, RainbowButton } from '@pkg/ui'
import './style.scss'
import { useRouter } from 'vue-router'
import md5 from 'blueimp-md5'
import {
  authMerchantDirect,
  authMessageCode,
  authMessageCodeThenChooseMerchant,
  type IAuthMerchant,
  loginByAccountAndPassword,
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

    const scope = computed(() => {
      return appStore.scope ?? localStorage.getItem('scope') ?? 'cs'
    })

    // 登录成功后跳转首页
    const onLoginSuccess = () => {
      console.log('[Login] onLoginSuccess called, navigating to /')
      router.replace('/')
    }

    watch(
      () => userStore.userInfo,
      (v) => {
        console.log('[Login] watch userInfo changed:', v)
        if (userStore.userInfo?.id) {
          console.log('[Login] userInfo has id, calling onLoginSuccess')
          onLoginSuccess()
        }
      },
      { immediate: true }
    )
    const state = reactive({
      type: 'pwd',
      mobile: localStorage.getItem('Last-Login-Mobile') || '',
      code: '',
      smsId: '',
      account: '',
      password: '',
      newPassword: '',
      qrcode: '',
      countDown: 30,
      proclaimed: false,
      loading: false,
      smsLoading: false,
      loginMethod: 'account' // 登录方式: 'account' | 'userName' | 'phoneNumber'
    })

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

          console.log('执行了action')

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
          router.replace('/home')

          return true
        })
        if (ok === true) {
          return void 0
        }
        return void 0
      }

      // STEP 密码登录
      if (state.type === 'pwd') {
        const { account, password, loginMethod } = state
        if (!account || !password) {
          return message.error('请输入账号和密码')
        }
        const loading = message.loading('登录中...')

        // 根据选择的登录方式构建请求参数
        const loginData: any = {
          password: md5(password),
          // 根据选择的登录方式添加相应字段
          ...(loginMethod === 'account' ? { account } :
            loginMethod === 'userName' ? { userName: account } :
              loginMethod === 'phoneNumber' ? { phoneNumber: account } : {})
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
              // 旧流程：需要选择商户
              merchantList.value = Array.isArray(d) ? d : []
              state.type = 'merchant'
              // 只有一个商户，自动触发选择
              if (merchantList.value.length === 1) {
                onMerchantChoose(0)
              }
            } else {
              useRequestErrorMessage(re)
            }
          })
          .catch((e) => {
            useRequestErrorMessage(e)
          })
          .finally(loading)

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
            if (res.success) {
              message.success(res.msg)
              state.loading = false
              state.type = 'pwd'
            } else {
              message.error(res.msg)
              state.loading = false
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
              message.error(err.response.data.error_description)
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
            merchantList.value = Array.isArray(res.data) ? res.data : []
            state.type = 'merchant'

            // 只有一个商户，自动触发选择
            if (merchantList.value.length === 1) {
              onMerchantChoose(0)
            }
          })
          .catch((err) => {
            message.error(err.response.data.error_description)
          })
          .finally(() => {
            state.loading = false
            state.code = ''
            state.smsId = ''
          })
      }
    }

    const onAuthResolve = async (res: any) => {
      console.log('[Login] onAuthResolve called, res:', res)
      const token = res?.access_token
        ? res.access_token
        : res?.token
          ? res.token
          : ''
      if (token) {
        localStorage.setItem(LOGIN_IDENTITY, token)
      }
      localStorage.setItem('Last-Login-Mobile', state.mobile)
      countdownRef.value = 0
      clearTimeout(countdownTimer)
      message.success('登录成功')
      console.log('[Login] userStore before set:', userStore.userInfo)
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
        console.log('[Login] Setting userInfo from res.userInfo:', formattedUserInfo)
        ;(userStore as any).userInfo = formattedUserInfo
        
        // 同时保存到 localStorage 供 authStore 使用（admin 应用的 MainLayout 依赖 authStore）
        const authUserInfo = {
          id: userInfo.id,
          userName: userInfo.userName || userInfo.name || '',
          avatar: userInfo.avatar || null
        }
        localStorage.setItem('USER_INFO', JSON.stringify(authUserInfo))
        console.log('[Login] Saved USER_INFO to localStorage:', authUserInfo)
      } else {
        // 等待获取用户信息完成后再跳转，确保页面能正确显示用户信息
        console.log('[Login] Fetching userInfo from API...')
        await userStore.getUserInfo()
        console.log('[Login] userInfo after getUserInfo:', userStore.userInfo)
      }
      console.log('[Login] userStore after set:', userStore.userInfo)
      onLoginSuccess()
    }

    const sms = () => {
      if (state.smsLoading || countdownRef.value > 0) {
        return false
      }
      state.smsLoading = true
      sendMessageCode(state.type === 'resetPassword' ? state.account : state.mobile)
        .then((res: any) => {
          if (res.code !== 200) {
            throw new Error(res.msg || res.data.msg)
          }
          message.success(res.msg || res.data.msg || '验证码发送成功，请留意短信')
          state.smsId = res.data.id
          countdownRef.value = 60
          countdown()
        })
        .catch((err) => {
          console.log(err)
          useRequestErrorMessage(err)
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
            value={state.mobile}
            onChange={(e) => (state.mobile = e.target.value as string)}
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入验证码"
            maxlength={6}
            value={state.code}
            onChange={(e) => (state.code = e.target.value as string)}
            suffix={
              <div class={['sms-btn clickable', countdownRef.value > 0 && '--disabled']} onClick={sms}>
                {countdownRef.value > 0 ? `${countdownRef.value}s` : state.smsLoading ? <Spin/> : '发送'}
              </div>
            }
          ></Input>
          <RainbowButton class="primary-btn" loading={state.loading} nativeType="submit">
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
          <div class="login-method-tabs">
            <Radio.Group
              value={state.loginMethod}
              onChange={(e) => (state.loginMethod = e.target.value as any)}
            >
              <Radio.Button value="account">手机号+密码</Radio.Button>
              <Radio.Button value="userName">用户名+密码</Radio.Button>
              <Radio.Button value="phoneNumber">手机号</Radio.Button>
            </Radio.Group>
          </div>

          <Input
            class="ipt"
            placeholder={state.loginMethod === 'phoneNumber' ? '请输入手机号' :
              state.loginMethod === 'userName' ? '请输入用户名' :
                '请输入手机号/用户名'}
            value={state.account}
            onChange={(e) => (state.account = e.target.value as string)}
          ></Input>
          <div class="ipt-wrap">
            {state.proclaimed ? (
              <Input
                class="ipt"
                placeholder="请输入密码"
                value={state.password}
                onChange={(e) => (state.password = e.target.value as string)}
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
                value={state.password}
                onChange={(e) => (state.password = e.target.value as string)}
                suffix={
                  <div class="suffix-icon" onClick={() => (state.proclaimed = true)}>
                    <Icon name="preview-close"></Icon>
                  </div>
                }
              ></Input>
            )}
          </div>

          <RainbowButton class="primary-btn" loading={state.loading} nativeType="submit">
            登录
          </RainbowButton>
          <div class="login-page-bottom-limit">
            <a onClick={() => (state.type = 'resetPassword')}>忘记密码？</a>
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
          message.error(err.response.data.error_description)
        })
        .finally(() => {
          isMerchantAuthLoading.value = false
        })
    }

    const merchantList = ref<IAuthMerchant[]>([])

    const MerchantChoose = () => {
      return (
        <div class="login-merchant">
          <Spin spinning={isMerchantAuthLoading.value}>
            <div class="login-merchant__title">
              请选择商户账号
              <a
                style="font-size:12px;margin-left:auto;"
                onClick={() => {
                  state.type = 'sms'
                }}
              >
                重新登录
                <Icon name="right"/>
              </a>
            </div>
            <div class="login-merchant__list ui-scrollbar">
              {merchantList.value.length === 0 && <Empty style="margin-top:48px;" description="无可登录的商户账号"/>}
              {merchantList.value.map((item, index) => {
                return (
                  <div
                    class="login-merchant__item clickable"
                    onClick={() => {
                      onMerchantChoose(index)
                    }}
                  >
                    <div class="login-merchant__avatar" style={{ backgroundImage: `url(${item.logoImgUri})` }}></div>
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
            value={state.account}
            onChange={(e) => (state.account = e.target.value as string)}
          ></Input>
          <Input
            class="ipt"
            placeholder="请输入验证码"
            maxlength={6}
            value={state.code}
            onChange={(e) => (state.code = e.target.value as string)}
            suffix={
              <div class={['sms-btn clickable', countdownRef.value > 0 && '--disabled']} onClick={sms}>
                {countdownRef.value > 0 ? `${countdownRef.value}s` : state.smsLoading ? <Spin/> : '发送'}
              </div>
            }
          ></Input>
          <Input
            class="ipt"
            type="password"
            placeholder="请输入新密码"
            value={state.newPassword}
            onChange={(e) => (state.newPassword = e.target.value as string)}
            suffix={
              <div class="suffix-icon" onClick={() => (state.proclaimed = true)}>
                <Icon name="preview-close"></Icon>
              </div>
            }
          ></Input>
          <RainbowButton class="primary-btn" loading={state.loading} nativeType="submit">
            重置密码
          </RainbowButton>
          <div class="toggle-type clickable" onClick={() => (state.type = 'pwd')}>
            返回
          </div>
        </form>
      )
    }

    return () => {
      return (
        <div class="login-page">
          {/* 背景模糊色块（缓慢流动） */}
          <div class="color-blobs" aria-hidden="true">
            <div class="blob blob--blue"></div>
            <div class="blob blob--pink"></div>
            <div class="blob blob--teal"></div>
          </div>
          <div class="frosted-film"></div>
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
              return Sms()
            })()}
          </div>
        </div>
      )
    }
  }
})