/**
 * integration：真人活跃统计（方案 .docs/12-03/真人活跃看板方案.md）
 *
 * 覆盖：
 *   ① 跨表去重：同一用户同一天在播放+点赞+评论均有行为，DAU 只算 1
 *   ② 在册过滤：status=0 的禁用账号不计入真人
 *   ③ 日界口径：昨天的行为计 WAU 不计今日 DAU
 *   ④ 分源字段：评论取 authorId（而非 userId）
 *
 * 运行：cd backend/apps/crossPlatformBackend
 *   cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/integration/active-user.service.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { activeUserService } from '../../../apps/crossPlatformBackend/src/service/ActiveUserService'
import User from '../../../apps/crossPlatformBackend/src/schema/user'
import UserPlayHistory from '../../../apps/crossPlatformBackend/src/schema/user/UserPlayHistory'
import BlogUserAction from '../../../apps/crossPlatformBackend/src/schema/blog/BlogUserAction'
import BlogComment from '../../../apps/crossPlatformBackend/src/schema/blog/BlogComment'

let ready = false

before(async () => {
  await getSeq()
  ready = true
})

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('真人活跃统计：跨表去重 + 在册过滤 + 日界口径', async () => {
  assert.ok(ready, '测试库未就绪')
  const seq = await getSeq()
  const baseline = await activeUserService.overview(7)
  const baseline90 = await activeUserService.overview(90)
  const stamp = Date.now()
  const uid = (suffix: string) => `t14dau_${stamp}_${suffix}`.slice(0, 32)
  const userA = uid('a')
  const userB = uid('b')
  const userC = uid('c')
  const disabled = uid('x')
  const oldUser = uid('old')
  const now = new Date()
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)

  await withTransaction(async () => {
    // 在册用户 A/B + 禁用用户 X
    for (const [id, status] of [[userA, 1], [userB, 1], [userC, 1], [oldUser, 1], [disabled, 0]] as const) {
      await User.create({
        id,
        userName: id,
        password: 'test-only',
        status
      } as any)
    }

    // A：今天播放 + 今天点赞 + 今天评论（同日三源，去重后只算 1 个 DAU）
    await UserPlayHistory.create({
      userId: userA,
      shareId: uid('share'),
      fid: 'fid-1',
      platform: 'QUARK',
      createdAt: now,
      updatedAt: now
    } as any)
    await BlogUserAction.create({
      userId: userA,
      actionType: 1,
      targetType: 1,
      targetId: uid('article'),
      createdAt: now
    } as any)
    await BlogComment.create({
      articleId: uid('article'),
      content: 'test-only',
      authorId: userA,
      authorName: 'A',
      createdAt: now,
      updatedAt: now
    } as any)

    // C：今天只评论（验证评论取 authorId 映射，且互动分源按用户去重）
    await BlogComment.create({
      articleId: uid('article-c'),
      content: 'test-only',
      authorId: userC,
      authorName: 'C',
      createdAt: now,
      updatedAt: now
    } as any)

    // B：昨天播放（计 WAU 不计今日 DAU）
    // sequelize-typescript 的 @UpdatedAt 会在 create 时覆盖显式传入值，故建行后用 raw SQL 回写时间
    await UserPlayHistory.create({
      userId: userB,
      shareId: uid('share2'),
      fid: 'fid-2',
      platform: 'QUARK'
    } as any)
    await seq.query(
      'UPDATE `userPlayHistory` SET `createdAt` = :d, `updatedAt` = :d WHERE `userId` = :uid',
      { replacements: { d: yesterday, uid: userB } }
    )

    // D：40 天前播放（只进 90 天窗口，不进 MAU/WAU/DAU）
    await UserPlayHistory.create({
      userId: oldUser,
      shareId: uid('share-old'),
      fid: 'fid-old',
      platform: 'QUARK'
    } as any)
    await seq.query(
      'UPDATE `userPlayHistory` SET `createdAt` = :d, `updatedAt` = :d WHERE `userId` = :uid',
      { replacements: { d: fortyDaysAgo, uid: oldUser } }
    )

    // X：禁用账号今天播放（应被在册过滤剔除）
    await UserPlayHistory.create({
      userId: disabled,
      shareId: uid('share3'),
      fid: 'fid-3',
      platform: 'QUARK',
      createdAt: now,
      updatedAt: now
    } as any)

    const result = await activeUserService.overview(7)

    // A 三源同日 + C 仅评论 → 今日 DAU 增 2（跨表去重 + 禁用账号 X 被过滤）
    assert.equal(result.dau, baseline.dau + 2, '今日 DAU 增加 A 与 C（跨表去重 + 在册过滤）')
    assert.equal(result.wau, baseline.wau + 3, '近 7 日 WAU 增加 A、B、C')
    assert.equal(result.daily.length, 7, '趋势长度等于 days')
    assert.equal(result.daily[6].dau, baseline.daily[6].dau + 2, '趋势末日与今日 DAU 一致')

    // 分源按用户去重：A（点赞+评论）算 1，C（仅评论）算 1
    const todayRow = result.daily[6]
    assert.equal(todayRow.interaction, baseline.daily[6].interaction + 2, '评论走 authorId 且与点赞同用户去重')
    assert.equal(todayRow.play, baseline.daily[6].play + 1, 'B 的昨日播放不计今日分源')

    // 90 天窗口：趋势长度与窗口去重总数按请求窗口扩展，MAU 仍固定 30 天
    const wide = await activeUserService.overview(90)
    assert.equal(wide.daily.length, 90, '请求 90 天时返回 90 天趋势')
    assert.equal(wide.totalActiveUsers, baseline90.totalActiveUsers + 4, '窗口去重总数覆盖 A/B/C/D')
    assert.equal(wide.mau, baseline90.mau + 3, 'MAU 固定近 30 天，40 天前的 D 不计入')
    assert.equal(wide.wau, baseline90.wau + 3, 'WAU 固定近 7 天，40 天前的 D 不计入')
  })
})
