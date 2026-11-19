/**
 * schema/user 模型校验分支单测（Wave2 mu / 方案 §5 矩阵 schema 补充）
 *
 * user 模型是全仓校验器最丰富的模型（@Length / validate.is 手机号 / @IsEmail / ENUM 默认值），
 * 与任务 E 项"合法/缺字段/超长/类型错"分支一一对应（Sequelize 内存 validate，纯内存零外呼）：
 * ① 属性契约：paranoid 软删除、githubId 表级唯一索引、默认值（status/gender）+ 双轨字段已删（roleId/isAdmin 不存在）；
 * ② 合法用户（userName 合法长度）通过 build validate；
 * ③ 缺字段：password 必填缺失 → notNull；
 * ④ 超长/过短：userName <2 或 >32 → length 校验失败（对应任务"超长"分支——全仓唯一的长度校验器）；
 * ⑤ 类型/格式错：phoneNumber 非 1[3-9] 开头 11 位 → is 校验失败；email 非邮箱形态 → isEmail 失败；
 * ⑥ null 跳过语义：校验器列允许为 null 时（userName 无 allowNull:false）不触发 length。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/schema/user.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type Model from 'sequelize/types/lib/model'
import { Sequelize } from 'sequelize-typescript'
import User from '../../../../apps/crossPlatformBackend/src/schema/user'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：模型装饰器定义纯内存，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// sequelize-typescript 模型需挂到 Sequelize 实例（addModels）后 build/validate 才可用；
// 构造只做元数据初始化，不 authenticate 不触网（纯内存）；after 关闭兜底释放
let seq: Sequelize
before(() => {
  seq = new Sequelize({ dialect: 'mysql', host: '127.0.0.1', logging: false, models: [User] })
})
after(async () => {
  try {
    await seq.close()
  } catch {
    // ignore
  }
})

const attrsOf = (m: unknown): Record<string, any> =>
  (m as unknown as { rawAttributes: Record<string, any> }).rawAttributes

async function validateOf(instance: Model): Promise<Array<{ path?: string; validatorKey?: string }> | null> {
  try {
    await instance.validate()
    return null
  } catch (err: unknown) {
    const e = err as { errors?: Array<{ path?: string; validatorKey?: string }> }
    return e.errors ?? [{ path: '(unknown)', message: String(err) }]
  }
}

const tableNameOf = (m: unknown): string =>
  (m as unknown as { getTableName(): unknown }).getTableName() as string

test('① 属性契约：tableName=user、paranoid 软删除、githubId 表级唯一索引、默认值', () => {
  assert.equal(tableNameOf(User), 'user')

  const options = (User as unknown as { options: { paranoid?: boolean; indexes: Array<{ name?: string; unique?: boolean; fields: string[] }> } }).options
  assert.equal(options.paranoid, true, 'user 启用软删除')
  const githubIdx = options.indexes.find((i) => i.name === 'uk_user_github_id')
  assert.ok(githubIdx, 'githubId 表级唯一索引（列级 unique 会在 alter:true 下产生重复索引）')
  assert.deepEqual(githubIdx?.fields, ['githubId'])

  const attrs = attrsOf(User)
  assert.equal(attrs.status.defaultValue, 1)
  assert.equal(attrs.gender.defaultValue, '保密', '性别默认「保密」')
  // 双轨收敛（2026-11-19 §8.3）：旧轨两列已物理删除，防止字段回潮
  assert.ok(!('roleId' in attrs), 'user.roleId 旧轨字段已删除')
  assert.ok(!('isAdmin' in attrs), 'user.isAdmin 旧轨字段已删除')
  assert.ok('deletedAt' in attrs, '软删除列存在')
})

test('② 合法用户（必填齐备+合法长度）通过 build validate', async () => {
  const ok = User.build({
    userName: 'admin',
    password: 'any-password',
    status: 1,
    phoneNumber: '13800138000',
    email: 'admin@example.com'
  })
  assert.equal(await validateOf(ok), null, '合法用户应通过内存校验')
})

test('③ 缺字段：status 显式 null → notNull（user 模型唯一 allowNull:false 无默认兜底的列）', async () => {
  // 勘察修正：password 列并无 allowNull:false（null 合法），真正的必填列是 status
  const missing = User.build({ userName: 'tester', password: 'x', status: null })
  const errors = await validateOf(missing)
  assert.ok(errors?.some((e) => e.path === 'status' && e.validatorKey === 'is_null'), 'status=null 报 notNull')
})

test('④ 超长/过短：userName <2 或 >32 → length 校验失败（2~32 契约）', async () => {
  const tooShort = User.build({ userName: 'a', password: 'x' })
  const shortErrors = await validateOf(tooShort)
  assert.ok(shortErrors?.some((e) => e.path === 'userName'), '1 字符应触发 userName 校验失败')

  const tooLong = User.build({ userName: '字'.repeat(33), password: 'x' })
  const longErrors = await validateOf(tooLong)
  assert.ok(longErrors?.some((e) => e.path === 'userName'), '33 字符应触发 userName 校验失败')

  // 边界内通过
  const boundary = User.build({ userName: '字'.repeat(32), password: 'x' })
  const boundaryErrors = await validateOf(boundary)
  assert.ok(!boundaryErrors?.some((e) => e.path === 'userName'), '32 字符恰好在边界内')
})

test('⑤ 格式/类型错：phoneNumber 正则与 email 形态校验', async () => {
  const badPhone = User.build({ userName: 'tester', password: 'x', phoneNumber: '12345' })
  const phoneErrors = await validateOf(badPhone)
  assert.ok(phoneErrors?.some((e) => e.path === 'phoneNumber'), '非 1[3-9] 开头 11 位应失败')

  const badEmail = User.build({ userName: 'tester', password: 'x', email: 'not-an-email' })
  const emailErrors = await validateOf(badEmail)
  assert.ok(emailErrors?.some((e) => e.path === 'email'), '非邮箱形态应失败')

  // 合法形态不报对应字段错误
  const good = User.build({ userName: 'tester', password: 'x', phoneNumber: '13800138000', email: 'a@b.co' })
  const goodErrors = await validateOf(good)
  assert.ok(!goodErrors?.some((e) => e.path === 'phoneNumber' || e.path === 'email'), '合法形态通过')
})

test('⑥ null 跳过语义：userName=null 不触发 length（校验器对 null 跳过），整体通过', async () => {
  const withNullName = User.build({ userName: null, password: 'x' })
  const errors = await validateOf(withNullName)
  assert.equal(errors, null, 'userName=null 跳过 length，password 有值 → 整体通过校验')
})
