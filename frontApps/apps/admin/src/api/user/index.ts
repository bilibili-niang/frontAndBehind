// 与全仓其余模块统一使用 @/api/request 实例（带滑动续期 / 401 重试），
// 不再使用 @pkg/core 的 request（无续期、401 不重试且 getAuthHeaders 硬编码 Basic 兜底）
import request from '@/api/request'

export interface LoginParams {
  userName: string
  password: string
}

export interface LoginResponse {
  token: string
  /** 与后端 UserService.login 实返结构对齐（service/UserService/index.ts:117-128 含 userName）；
   *  前端 auth store UserInfo 契约依赖 userName，缺失会把 syncCoreUserStore 等映射打成 TS2345 */
  userInfo: {
    id: string
    userName: string
    avatar: string | null
  }
}

// 登录
export const $login = (data: LoginParams) => {
  return request<LoginResponse>({
    method: 'post',
    url: '/api/user/login',
    data,
    // 登录前没有 token，不要带 Blade-Auth
    noToken: true,
  })
}

// 注册
export interface RegisterParams {
  userName: string
  email: string
  password: string
}

export interface RegisterResponse {
  id: string | number
  userName: string
  email: string
}

export const $register = (data: RegisterParams) => {
  return request<RegisterResponse>({
    method: 'post',
    url: '/api/user/register',
    data,
    noToken: true,
  })
}

