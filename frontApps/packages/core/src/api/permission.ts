import request from './request'
import { reqResolve } from '@pkg/utils'
import type { ResponseChain } from '@pkg/utils'

/**
 * 角色（角色制权限模型，2026-09 重构）
 * 细粒度权限/菜单 API 已随 permissions、menus 表一并移除
 */
export interface Role {
  id: string
  name: string
  displayName: string
  description?: string
  status: number
  isDefault: boolean
  dataScope?: number
  createdAt?: string
  updatedAt?: string
}

/**
 * 当前用户角色信息
 */
export interface UserRolesInfo {
  roles: string[]
}

/**
 * 创建角色数据
 */
export interface CreateRoleData {
  name: string
  displayName: string
  description?: string
  status?: number
  isDefault?: boolean
  dataScope?: number
}

/**
 * 更新角色数据
 */
export interface UpdateRoleData {
  displayName?: string
  description?: string
  status?: number
  isDefault?: boolean
  dataScope?: number
}

/**
 * 分配角色数据
 */
export interface AssignRoleData {
  userId: string
  roleIds: string[]
}

const requestData = (promise: Promise<any>) => promise.then((res: any) => res?.data?.data)

/**
 * 获取当前用户角色
 */
export const getCurrentPermissions = (): Promise<UserRolesInfo> => {
  return requestData(
    request({
      url: '/api/permission/current',
      method: 'get'
    })
  )
}

/**
 * 获取角色列表
 */
export const getRoleList = (params?: { current?: number; size?: number }): Promise<ResponseChain<any> | null> =>
  reqResolve(
    request({
      url: '/api/role/list',
      method: 'get',
      params
    })
  ).reqToast({ showSuccess: false, errorMsg: '获取角色列表失败' })

/**
 * 创建角色
 */
export const createRole = (data: CreateRoleData): Promise<ResponseChain<Role> | null> =>
  reqResolve(
    request({
      url: '/api/role/create',
      method: 'post',
      data
    })
  ).reqToast({ successMsg: '角色创建成功', errorMsg: '角色创建失败' })

/**
 * 更新角色
 */
export const updateRole = (id: string, data: UpdateRoleData): Promise<ResponseChain<Role> | null> =>
  reqResolve(
    request({
      url: `/api/role/update/${id}`,
      method: 'put',
      data
    })
  ).reqToast({ successMsg: '角色更新成功', errorMsg: '角色更新失败' })

/**
 * 删除角色
 */
export const deleteRole = (id: string): Promise<void> => {
  return requestData(
    request({
      url: `/api/role/delete/${id}`,
      method: 'delete'
    })
  )
}

/**
 * 为用户分配角色
 */
export const assignRolesToUser = (data: AssignRoleData): Promise<void> => {
  return requestData(
    request({
      url: '/api/role/assign',
      method: 'post',
      data
    })
  )
}

/**
 * 获取指定用户的角色
 */
export const getUserRoles = (userId: string): Promise<ResponseChain<Role[]> | null> =>
  reqResolve(
    request({
      url: `/api/role/user/${userId}`,
      method: 'get'
    })
  ).reqToast({ showSuccess: false, errorMsg: '获取用户角色失败' })
