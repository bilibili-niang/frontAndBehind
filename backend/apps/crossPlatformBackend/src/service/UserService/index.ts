import { userRepository, FindUserCriteria } from '@/repository/UserRepository'
import { userRoleRepository } from '@/repository/UserRoleRepository'
import { roleRepository } from '@/repository/RoleRepository'
import { permissionService, UserPermissionInfo } from '@/service/PermissionService'
import { jwtEncryption } from '@behind/utils'
import { UserInfo } from '@/types'
import bcrypt from 'bcryptjs'
import Role from '@/schema/role'
import UserRole from '@/schema/userRole'
import sequelize from '@/config/db'

/**
 * 登录凭证
 */
export interface LoginCredentials {
  userName?: string
  phoneNumber?: string
  account?: string
  password?: string
}

/**
 * 登录结果
 */
export interface LoginResult {
  token: string
  userInfo: UserInfo
  permissions: UserPermissionInfo
}

/**
 * 创建用户数据
 */
export interface CreateUserData {
  userName?: string
  password?: string
  phoneNumber?: string
  email?: string
  avatar?: string
  gender?: string
  [key: string]: any
}

/**
 * 注册数据
 */
export interface RegisterData {
  userName: string
  email: string
  password: string
}

/**
 * 用户 Service
 * 处理用户相关的业务逻辑
 */
export class UserService {
  /**
   * 用户登录
   * @param credentials 登录凭证
   * @returns 登录结果
   * @throws Error 登录失败时抛出错误
   */
  async login(credentials: LoginCredentials): Promise<LoginResult> {
    const { userName, phoneNumber, account, password } = credentials

    // 验证至少提供一个账号标识
    if (!userName && !phoneNumber && !account) {
      throw new Error('账号错误：userName 或 phoneNumber 至少提供一个')
    }

    if (!password) {
      throw new Error('密码不能为空')
    }

    // 先查询用户（不带密码条件）
    let user: any = null
    if (userName) {
      user = await userRepository.findByUserName(userName)
    } else if (phoneNumber) {
      user = await userRepository.findByCredentials({ phoneNumber } as FindUserCriteria)
    } else if (account) {
      if (/^1[3-9]\d{9}$/.test(account)) {
        user = await userRepository.findByCredentials({ phoneNumber: account } as FindUserCriteria)
      } else {
        user = await userRepository.findByUserName(account)
      }
    }

    if (!user) {
      throw new Error('用户不存在或密码错误')
    }

    const plain = typeof user.toJSON === 'function' ? user.toJSON() : user

    // 检查账号状态
    if (plain.status === 0) {
      throw new Error('账号已被禁用')
    }

    // 密码校验：兼容 bcrypt 和旧 md5
    const isValid = await this.comparePassword(password, plain.password)
    if (!isValid) {
      throw new Error('用户不存在或密码错误')
    }

    // 移除密码字段
    const { password: _, ...userWithoutPassword } = plain

    // 生成 JWT
    const token = jwtEncryption(userWithoutPassword)

    // 构建用户信息
    const userInfo: UserInfo = {
      id: plain.id,
      userName: plain.userName,
      avatar: plain.avatar,
      phoneNumber: plain.phoneNumber,
      email: plain.email,
      gender: plain.gender,
      isAdmin: plain.isAdmin,
      status: plain.status,
      createdAt: plain.createdAt,
      updatedAt: plain.updatedAt,
    }

    // 获取用户权限信息
    const permissions = await permissionService.getUserPermissions(plain.id)

    return { token, userInfo, permissions }
  }

  /**
   * 用户注册
   */
  async register(data: RegisterData) {
    const { userName, email, password } = data

    // 查重
    const existByName = await userRepository.findByUserName(userName)
    if (existByName) {
      throw new Error('用户名已存在')
    }

    const existByEmail = await userRepository.findByEmail(email)
    if (existByEmail) {
      throw new Error('邮箱已被注册')
    }

    // 查找默认角色
    const defaultRole = await Role.findOne({ where: { isDefault: true } })

    // 密码加密
    const hashedPassword = await bcrypt.hash(password, 10)

    const transaction = await sequelize.transaction()
    try {
      // 创建用户
      const user = await userRepository.createUser({
        userName,
        email,
        password: hashedPassword,
        roleId: defaultRole ? Number(defaultRole.id) : 1,
        status: 1,
      })

      // 分配默认角色到 user_roles 表
      if (defaultRole) {
        await UserRole.create({
          userId: user.id,
          roleId: defaultRole.id,
        }, { transaction })
      }

      await transaction.commit()

      return {
        id: user.id,
        userName: user.userName,
        email: user.email,
      }
    } catch (err) {
      await transaction.rollback()
      throw err
    }
  }

  /**
   * 密码比对（兼容 bcrypt 和 md5）
   * 前端发送明文密码，后端根据存储格式选择比对方式
   */
  private async comparePassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    // bcrypt 格式：以 $2 开头
    if (hashedPassword.startsWith('$2')) {
      return await bcrypt.compare(plainPassword, hashedPassword)
    }
    // 旧 md5 格式：32位十六进制（存储的是 md5(明文)）
    if (/^[a-f0-9]{32}$/i.test(hashedPassword)) {
      const md5 = require('md5')
      return md5(plainPassword) === hashedPassword
    }
    return false
  }

  /**
   * 修改用户状态
   */
  async updateStatus(userId: string, status: number, currentUserId?: string) {
    const user = await userRepository.findById(userId)
    if (!user) {
      throw new Error('用户不存在')
    }

    const plain = typeof user.toJSON === 'function' ? user.toJSON() : user

    // 禁止修改 admin 状态
    if (plain.isAdmin === true || plain.isAdmin === 1) {
      throw new Error('禁止修改管理员状态')
    }

    // 禁止将自己禁用
    if (currentUserId && userId === String(currentUserId)) {
      throw new Error('禁止将自己禁用')
    }

    await userRepository.updateUser(userId, { status })
  }

  /**
   * 获取用户详情
   */
  async getUserDetail(id: string) {
    const user = await userRepository.findById(id)
    if (!user) {
      throw new Error('用户不存在')
    }
    const plain = typeof user.toJSON === 'function' ? user.toJSON() : user
    const { password: _, ...result } = plain
    return result
  }

  /**
   * 更新用户信息
   */
  async updateUserInfo(id: string, data: { userName?: string; email?: string; phoneNumber?: string; avatar?: string }) {
    // 查重
    if (data.userName) {
      const exist = await userRepository.findByUserName(data.userName)
      if (exist && String(exist.id) !== String(id)) {
        throw new Error('用户名已存在')
      }
    }
    if (data.email) {
      const exist = await userRepository.findByEmail(data.email)
      if (exist && String(exist.id) !== String(id)) {
        throw new Error('邮箱已被注册')
      }
    }

    const user = await userRepository.updateUser(id, data)
    if (!user) {
      throw new Error('用户不存在')
    }
    return user
  }

  /**
   * 变更用户角色
   */
  async changeUserRole(userId: string, roleId: string) {
    const user = await userRepository.findById(userId)
    if (!user) {
      throw new Error('用户不存在')
    }

    const transaction = await sequelize.transaction()
    try {
      await userRepository.updateUser(userId, { roleId: Number(roleId) })

      // 更新 user_roles 表
      await UserRole.destroy({ where: { userId }, transaction })
      await UserRole.create({ userId, roleId }, { transaction })

      await transaction.commit()
    } catch (err) {
      await transaction.rollback()
      throw err
    }
  }

  /**
   * 重置用户密码
   */
  async resetPassword(userId: string, newPassword: string) {
    const user = await userRepository.findById(userId)
    if (!user) {
      throw new Error('用户不存在')
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)
    await userRepository.updateUser(userId, { password: hashedPassword })
  }

  /**
   * 自行修改密码（需校验旧密码）
   * @param userId 用户 ID
   * @param oldPassword 旧密码
   * @param newPassword 新密码
   */
  async changeOwnPassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await userRepository.findById(userId)
    if (!user) {
      throw new Error('用户不存在')
    }

    // 校验旧密码（兼容 bcrypt/md5）
    const plain = typeof user.toJSON === 'function' ? user.toJSON() : user
    const isValid = await this.comparePassword(oldPassword, plain.password)
    if (!isValid) {
      throw new Error('原密码不正确')
    }

    // 新旧密码不能相同
    if (oldPassword === newPassword) {
      throw new Error('新密码不能与原密码相同')
    }

    // 加密新密码并更新
    const hashedPassword = await bcrypt.hash(newPassword, 10)
    await userRepository.updateUser(userId, { password: hashedPassword })
  }

  /**
   * 创建用户
   * @param userData 用户数据
   * @returns 创建的用户
   */
  async create(userData: CreateUserData) {
    const { password, ...restData } = userData

    if (!password) {
      throw new Error('密码不能为空')
    }

    // 业务规则：管理员状态必须为 1
    let status = restData.status
    if (restData.isAdmin === true || restData.isAdmin === 1) {
      status = 1
    }

    return await userRepository.create({
      ...restData,
      password,
      status
    })
  }

  /**
   * 获取用户列表
   * @param current 当前页
   * @param size 每页大小
   * @returns 分页结果（每条记录附加 roles 字段）
   */
  async getUserList(current: number, size: number) {
    const result = await userRepository.findUserList(current, size)

    // 为每条用户记录聚合角色信息
    if (result.records && result.records.length > 0) {
      const userIds = result.records.map(u => u.id)

      // 1. 批量查询所有这些用户的角色关联
      const allUserRoles = await userRoleRepository.findByUserIds(userIds)

      // 2. 按 userId 分组
      const userRolesMap = new Map<string, string[]>()
      for (const ur of allUserRoles) {
        if (!userRolesMap.has(ur.userId)) {
          userRolesMap.set(ur.userId, [])
        }
        userRolesMap.get(ur.userId)!.push(ur.roleId)
      }

      // 3. 批量查询角色详情
      const allRoleIds = [...new Set(allUserRoles.map(ur => ur.roleId))]
      let roleMap = new Map<string, any>()
      if (allRoleIds.length > 0) {
        const roles = await roleRepository.findByIds(allRoleIds)
        roleMap = new Map(roles.map(r => [r.id, r]))
      }

      // 4. 附加到每条记录（使用 setDataValue 确保 toJSON 序列化时保留）
      for (const record of result.records) {
        const roleIds = userRolesMap.get(record.id) || []
        const roles = roleIds.map(rid => roleMap.get(rid)).filter(Boolean)
        record.setDataValue('roles', roles)
      }
    }

    return result
  }

  /**
   * 更新用户
   * @param id 用户 ID
   * @param userData 用户数据
   * @returns 更新后的用户
   */
  async update(id: string, userData: Partial<CreateUserData>) {
    // 业务规则：管理员状态必须为 1
    let status = userData.status
    if (userData.isAdmin === true || userData.isAdmin === 1) {
      status = 1
    }

    return await userRepository.updateUser(id, {
      ...userData,
      status
    })
  }

  /**
   * 删除用户
   * @param id 用户 ID
   * @returns 删除的记录数
   */
  async deleteUser(id: string): Promise<number> {
    return await userRepository.deleteById(id)
  }

  /**
   * 检查用户是否存在
   * @param id 用户 ID
   * @returns 是否存在
   */
  async checkUserExists(id: string): Promise<boolean> {
    const user = await userRepository.findById(id)
    return !!user
  }
}

export const userService = new UserService()
