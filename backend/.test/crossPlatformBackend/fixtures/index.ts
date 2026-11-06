/**
 * 测试数据工厂（方案 §2 表格第 6 行 / §3 fixtures/index.ts）
 *
 * 契约：
 *   - 默认值唯一化：每字段默认值带 t14d_ 前缀 + 随机后缀，互不冲突、可重复调用、无顺序依赖；
 *     （roles 表有 name 唯一索引、user 场景常按 userName 查——唯一默认值避免跨用例互踩）
 *   - 参数覆盖：overrides 深度合并仅一层（工厂字段均为平铺属性）；
 *   - 类型对齐 src/schema 对应模型（import type 编译期擦除，不触发模型加载副作用）；
 *   - 所有默认值均带 t14d_ 测试数据前缀（§4 约定），与 cleanupByPrefix 清理策略对齐。
 */

/** 唯一后缀生成器：时间戳36进制 + 自增 + 随机段，保证同进程内唯一 */
let seqCounter = 0
const uid = (): string =>
  `${Date.now().toString(36)}${(seqCounter++).toString(36)}${Math.random().toString(36).slice(2, 8)}`

// ---------------------------------------------------------------------------
// User（src/schema/user/index.ts，表 user，paranoid 软删，githubId 唯一索引）
// ---------------------------------------------------------------------------
import type User from '../../../apps/crossPlatformBackend/src/schema/user'

export interface UserData {
  userName: string
  password: string
  roleId: string | number
  isAdmin: boolean
  status: number
  avatar?: string
  githubId?: number | null
  githubLogin?: string | null
}

export function buildUserData(overrides: Partial<UserData> = {}): UserData {
  return {
    userName: `${'t14d_u'}_${uid()}`,
    password: '123456',
    roleId: 1,
    isAdmin: false,
    status: 1,
    ...overrides
  }
}

/** User 模型创建属性别名（供集成用例 Model.create(buildUserData()) 直接使用） */
export type UserCreateAttrs = Partial<User> & UserData

// ---------------------------------------------------------------------------
// Role（src/schema/role/index.ts，表 roles，name 唯一索引 roles_name_unique）
// ---------------------------------------------------------------------------
import type Role from '../../../apps/crossPlatformBackend/src/schema/role'

export interface RoleData {
  name: string
  displayName: string
  description?: string
  status?: number
  isDefault?: boolean
  dataScope?: number
}

export function buildRoleData(overrides: Partial<RoleData> = {}): RoleData {
  const suffix = uid()
  return {
    name: `t14d_role_${suffix}`,
    displayName: `测试角色_${suffix}`,
    description: 'fixtures 自动生成测试角色',
    status: 1,
    isDefault: false,
    dataScope: 1,
    ...overrides
  }
}

export type RoleCreateAttrs = Partial<Role> & RoleData

// ---------------------------------------------------------------------------
// Navigation（src/schema/navigation/index.ts，表 navigation，paranoid 软删）
// ---------------------------------------------------------------------------
import type Navigation from '../../../apps/crossPlatformBackend/src/schema/navigation'

export interface NavigationData {
  name: string
  scene: string
  status?: number
  editUser?: string
  config?: string | object
  description?: string
}

export function buildNavigationData(overrides: Partial<NavigationData> = {}): NavigationData {
  const suffix = uid()
  return {
    name: `t14d_nav_${suffix}`,
    // scene 默认也唯一化：findActiveByScene 按 scene 取激活行，唯一 scene 避免跨用例互踩
    scene: `t14d_scene_${suffix}`,
    status: 1,
    editUser: 'test-fixture',
    config: JSON.stringify({ tabBar: [{ key: 'home', text: '首页' }] }),
    description: 'fixtures 自动生成测试导航',
    ...overrides
  }
}

export type NavigationCreateAttrs = Partial<Navigation> & NavigationData
