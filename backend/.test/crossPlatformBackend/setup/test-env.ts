/**
 * 测试环境唯一入口（方案 §4 测试库隔离设计，最高安全约束）
 *
 * 职责（幂等，多进程并发安全）：
 *   ① 守卫断言：测试目标库名必须以 `_test` 结尾，否则 throw（防误配指向生产库 admin_project）；
 *      上游 .env.development 携带的 dev 库名一律强制覆盖为测试库，测试进程永不触碰生产库；
 *   ② mysql2 直连（只借 .env.development 的连接权限）→
 *      CREATE DATABASE IF NOT EXISTS admin_project_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci；
 *   ③ 注入 process.env.DATABASE_NAME='admin_project_test'
 *      —— 必须先于任何 src import（config/db.ts:53 env 优先、:144 模块加载即 authenticate）；
 *   ④ 动态 import src/config/db 的 seq → authenticate() + sync()（默认 alter:false，只建缺失表，不改已有结构）；
 *   ⑤ 最小 seed：测试库为空库，user 表无 admin 用户会导致 helpers/http.loginAdmin 真实登录失败，
 *      故在 sync 后确保存在 admin（bcrypt 123456，isAdmin=true）——只 INSERT，不覆盖已有行。
 *
 * 红线（§4 / §9，任何人不得违反）：
 *   - 禁止 DROP DATABASE / TRUNCATE 全库；
 *   - sync 只用默认 alter:false（建缺表），禁止 alter:true / force:true；
 *   - 测试库与生产库同实例（122.51.117.18），隔离靠 schema 边界 + 本守卫 + 最小写权限姿态。
 *
 * 运行方式：不直接运行本文件；任何需要 DB 的测试经 helpers/db.ts 或 helpers/http.ts 间接调用 ensureTestEnv()。
 * 依赖注入链：pnpm test:* → dotenv -e .env.development（DATABASE_HOST/PORT/USER_NAME/DATABASE_PASSWORD）→ tsx --test
 */
import * as mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'

/** 测试库常量：守卫断言 1 的保护对象 */
const TEST_DB_NAME = 'admin_project_test'

/** loginAdmin() 真实登录所依赖的种子管理员 */
const SEED_ADMIN_USER = 'admin'
const SEED_ADMIN_PASSWORD = '123456'

/** 内部缓存：Promise 级幂等（并发调用共享同一次执行） */
let ensurePromise: Promise<void> | null = null

async function doEnsure(): Promise<void> {
  // ---------- ① 守卫断言（§4 最高安全约束） ----------
  if (!TEST_DB_NAME.endsWith('_test')) {
    throw new Error(
      `[test-env] 守卫断言失败：测试库名 "${TEST_DB_NAME}" 不以 _test 结尾，拒绝执行（防误伤同实例生产库 admin_project）`
    )
  }
  const incoming = process.env.DATABASE_NAME
  if (incoming && incoming !== TEST_DB_NAME) {
    // .env.development 正常携带 dev 库名（admin_project）；无论上游传什么，一律强制纠正为测试库。
    console.warn(`[test-env] 上游 DATABASE_NAME="${incoming}"，已强制覆盖为测试库 "${TEST_DB_NAME}"（测试进程永不写生产库）`)
  }

  // ---------- ② 借 dev 凭据直连建库（IF NOT EXISTS，幂等） ----------
  const host = process.env.DATABASE_HOST || '127.0.0.1'
  const port = Number(process.env.DATABASE_PORT || 3306)
  const user = process.env.USER_NAME
  const password = process.env.DATABASE_PASSWORD
  if (!user || password === undefined) {
    throw new Error('[test-env] 缺 USER_NAME / DATABASE_PASSWORD（应经 dotenv -e .env.development 注入后运行 tsx --test）')
  }
  const conn = await mysql.createConnection({ host, port, user, password })
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${TEST_DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    )
  } finally {
    await conn.end()
  }

  // ---------- ③ 注入环境变量（必须先于任何 src import：db.ts:53 env 优先） ----------
  process.env.DATABASE_NAME = TEST_DB_NAME

  // ---------- ④ 动态 import seq：authenticate + sync（alter:false 只建缺表） ----------
  const dbModule = await import('../../../apps/crossPlatformBackend/src/config/db')
  const seq = dbModule.default
  await seq.authenticate()
  await seq.sync() // 注意：保持默认 alter:false —— 只建缺失表，绝不改动已有表结构

  // ---------- ④b 带外 DDL 迁移：share.hasTree STORED 生成列（2026-11-09 接线） ----------
  // 该列由 src/migrations/2026-10-08-001 管理（模型未声明属预期，见迁移文件注释 14-18 行），
  // sync 只建缺表不带此列 → 测试库必须补跑迁移，否则公开口径/列表投影查询报 Unknown column。
  // 迁移自身幂等（describeTable 检查，已有列自动跳过），生产库重跑无副作用。
  const { DataTypes } = await import('sequelize')
  const hasTreeMigration = (
    await import('../../../apps/crossPlatformBackend/src/migrations/2026-10-08-001-share-has-tree')
  ).default
  await hasTreeMigration.up(seq.getQueryInterface(), DataTypes)

  // 带外 DDL 迁移：resume.viewCount 加列（2026-11-12 扩展①公开分享）
  const viewCountMigration = (
    await import('../../../apps/crossPlatformBackend/src/migrations/2026-11-12-002-resume-viewcount')
  ).default
  await viewCountMigration.up(seq.getQueryInterface(), DataTypes)

  // 带外 DDL 迁移：resume.lang 加列（2026-11-12 扩展⑨多语言）
  const langMigration = (
    await import('../../../apps/crossPlatformBackend/src/migrations/2026-11-12-003-resume-lang')
  ).default
  await langMigration.up(seq.getQueryInterface(), DataTypes)

  // ---------- ⑤ 最小 seed：确保 admin 存在（真实登录链路依赖） ----------
  const userModule = await import('../../../apps/crossPlatformBackend/src/schema/user')
  const User = userModule.default
  let adminUser = await User.findOne({ where: { userName: SEED_ADMIN_USER } })
  if (!adminUser) {
    adminUser = await User.create({
      userName: SEED_ADMIN_USER,
      password: bcrypt.hashSync(SEED_ADMIN_PASSWORD, 10),
      roleId: 1,
      isAdmin: true,
      status: 1
    })
  }

  // roleMust('admin') 走 user_roles → roles 查库（角色制权限模型），空库必须补种 admin 角色及绑定
  const roleModule = await import('../../../apps/crossPlatformBackend/src/schema/role')
  const Role = roleModule.default
  const userRoleModule = await import('../../../apps/crossPlatformBackend/src/schema/userRole')
  const UserRole = userRoleModule.default

  let adminRole = await Role.findOne({ where: { name: 'admin' } })
  if (!adminRole) {
    adminRole = await Role.create({
      name: 'admin',
      displayName: '管理员',
      description: '测试库种子管理员角色',
      status: 1,
      isDefault: false,
      dataScope: 1
    })
  }

  const userId = String((adminUser as any).id)
  const roleId = String((adminRole as any).id)
  const bound = await UserRole.findOne({ where: { userId, roleId } })
  if (!bound) {
    await UserRole.create({ userId, roleId })
  }
}

/**
 * 幂等测试环境入口：首次调用执行 ①→⑤，之后直接复用缓存的 Promise。
 * 失败时不缓存（下次调用重试），避免一次瞬时故障把整个测试进程锁死。
 */
export function ensureTestEnv(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = doEnsure().catch((err: unknown) => {
      ensurePromise = null
      throw err
    })
  }
  return ensurePromise
}

/** 仅供测试断言/报告使用的只读常量 */
export const TEST_DATABASE_NAME = TEST_DB_NAME
