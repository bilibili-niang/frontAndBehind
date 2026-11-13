import request from '../request'

export const $accountList=(params:any)=>{
  return request({
    url:'/api/user/list',
    params,
    method:'get'
  })
}

export const $accountCreate=(data:any)=>{
  return request({
    url:'/api/user/create',
    data,
    method:'post'
  })
}

export const $accountDelete=(id:string)=>{
  return request({
    url:'/api/user/delete',
    params:{
      id
    },
    method:'delete'
  })
}

// API 响应类型
export interface AccountDetailResponse {
  id: string
  userName: string
  avatar: string | null
  phoneNumber: string | null
  email: string | null
  gender: string | null
  roleId: string | number | null
  isAdmin: boolean | number
  status: number
  createdAt: string
  updatedAt: string
}

export interface AccountUpdateResponse {
  id: string
  userName: string
  updatedAt: string
}

export interface AccountUpdateStatusResponse {
  success: boolean
  msg?: string
  data?: unknown
}

export interface AccountChangeRoleResponse {
  success: boolean
  msg?: string
  data?: unknown
}

export interface AccountResetPasswordResponse {
  success: boolean
  msg?: string
  data?: unknown
}

// 更新用户状态
export const $accountUpdateStatus = (data: { id: string; status: 0 | 1 }) => {
  return request<AccountUpdateStatusResponse>({
    url: '/api/user/status',
    data,
    method: 'put',
  })
}

// 获取用户详情
export const $accountDetail = (id: string) => {
  return request<AccountDetailResponse>({
    url: `/api/user/detail/${id}`,
    method: 'get',
  })
}

// 更新用户信息
export const $accountUpdate = (id: string, data: { userName?: string; email?: string; phoneNumber?: string; avatar?: string }) => {
  return request<AccountUpdateResponse>({
    url: `/api/user/update/${id}`,
    data,
    method: 'put',
  })
}

// 变更用户角色
export const $accountUpdateRole = (id: string, data: { roleId: string }) => {
  return request<AccountChangeRoleResponse>({
    url: `/api/user/role/${id}`,
    data,
    method: 'put',
  })
}

// 重置用户密码
export const $accountResetPassword = (id: string, data: { password: string }) => {
  return request<AccountResetPasswordResponse>({
    url: `/api/user/password/${id}`,
    data,
    method: 'put',
  })
}

// 解绑用户 GitHub 绑定（管理员代操作）
export const $accountUnbindGithub = (id: string) => {
  return request<AccountUpdateStatusResponse>({
    url: `/api/user/github-bind/${id}`,
    method: 'delete',
  })
}

// 自行修改密码（需校验旧密码）
export const $changePassword = (data: { oldPassword: string; newPassword: string }) => {
  return request({
    url: '/api/user/change-password',
    data,
    method: 'put',
  })
}