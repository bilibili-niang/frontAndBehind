/**
 * 连库实测：GET /play-history/unfinished 的筛选与排序口径
 * 运行：在 backend/apps/crossPlatformBackend 下用本地 .env 加载后 tsx 执行
 */
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import UserPlayHistory from '../../backend/apps/crossPlatformBackend/src/schema/user/UserPlayHistory'
import UserPlayHistoryRepository from '../../backend/apps/crossPlatformBackend/src/repository/UserPlayHistoryRepository'

async function main() {
  await seq.authenticate()
  const userIds = (
    await UserPlayHistory.findAll({ attributes: ['userId'], group: ['userId'], limit: 50 })
  ).map((r) => r.userId)
  let pick: { uid: string; all: UserPlayHistory[]; expected: UserPlayHistory[] } | null = null
  for (const uid of userIds) {
    const all = await UserPlayHistory.findAll({ where: { userId: uid }, order: [['updatedAt', 'DESC']] })
    const expected = all.filter((r) => !r.duration || r.duration === 0 || r.position / r.duration < 0.9)
    if (!pick && all.length) pick = { uid, all, expected }
    // 优先找同时含「已看完 + 未完成」的用户，才能验证排除逻辑
    if (expected.length > 0 && expected.length < all.length) {
      pick = { uid, all, expected }
      break
    }
  }
  if (!pick) {
    console.log(JSON.stringify({ result: 'NO_DATA' }))
    await seq.close()
    return
  }
  const { uid: userId, all, expected } = pick
  const actual = await new UserPlayHistoryRepository().findUnfinishedByUser(userId, 50)

  const actualIds = actual.map((r) => r.id).join(',')
  const expectedIds = expected.map((r) => r.id).join(',')
  const orderOk = actual.every(
    (r, i) => i === 0 || actual[i - 1].updatedAt.getTime() >= r.updatedAt.getTime()
  )
  const detail = all.slice(0, 8).map((r) => ({
    fileName: r.fileName,
    duration: r.duration,
    position: r.position,
    unfinished: !r.duration || r.duration === 0 || r.position / r.duration < 0.9
  }))

  console.log(
    JSON.stringify(
      {
        userId,
        total: all.length,
        expectedUnfinished: expected.length,
        actualUnfinished: actual.length,
        idsMatch: actualIds === expectedIds,
        orderDescOk: orderOk,
        mixedSample: expected.length < all.length,
        detail
      },
      null,
      2
    )
  )
  if (actualIds !== expectedIds || !orderOk) process.exitCode = 1
  await seq.close()
}

main().catch(async (err) => {
  console.error(err)
  await seq.close().catch(() => undefined)
  process.exitCode = 1
})
