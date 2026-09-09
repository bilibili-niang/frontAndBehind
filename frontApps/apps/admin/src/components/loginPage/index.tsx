import { defineComponent } from 'vue'
import CoreLoginView from '@pkg/core/src/views/login'
import LandingHeader from '@/components/landing/LandingHeader'
import './style.scss'

/**
 * 带落地页 Header 的登录页
 *
 * core 注册的 /login 是无布局独立页，未登录用户进入后没有任何返回入口；
 * 这里包一层 LandingHeader 提供品牌导航，登录表单复用 core 的 LoginView。
 */
export default defineComponent({
  name: 'LandingLoginPage',
  setup() {
    return () => (
      <div class="login-with-landing">
        <LandingHeader hideAuthActions />
        <CoreLoginView />
      </div>
    )
  }
})
