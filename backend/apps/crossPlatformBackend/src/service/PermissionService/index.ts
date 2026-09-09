import { roleRepository } from '@/repository/RoleRepository'
import { userRoleRepository } from '@/repository/UserRoleRepository'
import Role from '@/schema/role'
import { debug } from '@/config/log4j'
import type { PaginationResult } from '@/types/common'
import type { CreateRoleData, UpdateRoleData } from './types'

/**
 * 角色服务（角色制权限模型，2026-09 重构）
 *
 * 细粒度权限（permissions/role_permissions/menus）已移除，
 * 访问策略收敛为三级：public / login（jwtMust）/ admin（roleMust('admin')）。
 * 本服务只负责角色本身与用户-角色绑定。
 */
export class RoleService {
  /**
   * 获取用户角色名列表（roleMust / WS 鉴权 / 登录返回共用）
   */
  async getUserRoleNames(userId: string): Promise<string[]> {
    const userRoles = await userRoleRepository.findByUserId(userId)
    if (userRoles.length === 0) return []
    const roleIds = userRoles.map(ur => ur.roleId)
    const roles = await roleRepository.findByIds(roleIds)
    return roles.filter(r => r.status === 1).map(r => r.name)
  }

  async hasRole(userId: string, role: string): Promise<boolean> {
    const names = await this.getUserRoleNames(userId)
    return names.includes(role)
  }

  /**
   * 创建角色
   */
  async createRole(data: CreateRoleData): Promise<Role> {
    debug(`创建角色: ${data.name}`)

    const existingRole = await roleRepository.findByName(data.name)
    if (existingRole) {
      throw new Error(`角色 ${data.name} 已存在`)
    }

    return await roleRepository.create({
      name: data.name,
      displayName: data.displayName,
      description: data.description || '',
      status: data.status ?? 1,
      isDefault: data.isDefault ?? false,
      dataScope: data.dataScope ?? 1
    })
  }

  /**
   * 更新角色
   */
  async updateRole(roleId: string, data: UpdateRoleData): Promise<Role | null> {
    debug(`更新角色: ${roleId}`)

    const updateData: any = {}
    if (data.displayName !== undefined) updateData.displayName = data.displayName
    if (data.description !== undefined) updateData.description = data.description
    if (data.status !== undefined) updateData.status = data.status
    if (data.isDefault !== undefined) updateData.isDefault = data.isDefault
    if (data.dataScope !== undefined) updateData.dataScope = data.dataScope

    await roleRepository.update(roleId, updateData)
    return await roleRepository.findById(roleId)
  }

  /**
   * 删除角色（连带解除用户绑定）
   */
  async deleteRole(roleId: string): Promise<boolean> {
    debug(`删除角色: ${roleId}`)

    await userRoleRepository.deleteByRoleId(roleId)
    const deleted = await roleRepository.deleteById(roleId)
    return deleted > 0
  }

  /**
   * 为用户分配角色（全量覆盖式）
   */
  async assignRolesToUser(userId: string, roleIds: string[]): Promise<void> {
    debug(`为用户分配角色: ${userId}, ${roleIds.join(', ')}`)

    await userRoleRepository.deleteByUserId(userId)
    if (roleIds.length > 0) {
      await userRoleRepository.batchCreate(userId, roleIds)
    }
  }

  /**
   * 获取用户的角色详情列表
   */
  async getUserRoles(userId: string): Promise<Role[]> {
    const userRoles = await userRoleRepository.findByUserId(userId)
    if (userRoles.length === 0) return []
    return await roleRepository.findByIds(userRoles.map(ur => ur.roleId))
  }

  /**
   * 获取角色列表（分页）
   */
  async getRoleList(criteria: { name?: string; status?: number }, current: number, size: number): Promise<PaginationResult<Role>> {
    return await roleRepository.findByCriteria(criteria, current, size)
  }
}

export const roleService = new RoleService()
