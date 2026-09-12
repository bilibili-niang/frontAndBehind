import { request } from '@pkg/core'

export interface LoginParams {
  userName: string
  password: string
}

export interface LoginResponse {
  token: string
  userInfo: {
    id: string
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

// 创建用户
export interface CreateUserParams {
  userName: string
  password: string
}

export interface CreateUserResponse {
  id?: string
  userName: string
  password?: string
}
}
