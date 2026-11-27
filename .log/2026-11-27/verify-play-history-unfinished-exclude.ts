/**
 * 连库实测：已看完记录（position/duration >= 0.9）必须被 unfinished 查询排除。
 * 临时插入一条测试记录，验证后 finally 清理，不残留。
 */
import { randomUUID } from 'crypto'
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import UserPlayHistory from '../../backend/apps/crossPlatformBackend/src/schema/user/UserPlayHistory'
import UserPlayHistoryRepository from '../../backend/apps/crossPlatformBackend/src/repository/UserPlayHistoryRepository'

async function main() {
  await seq.authenticate()
  const sample = await UserPlayHistory.findOne({ order: [['updatedAt', 'DESC']] })
  if (!sample) {
    console.log(JSON.stringify({ result: 'NO_DATA' }))
    await seq.close()
    return
  }
  const id = randomUUID().replace(/-/g, '')
  await UserPlayHistory.create({
    id,
    userId: sample.userId,
    shareId: randomUUID().replace(/-/g, ''),
    fid: `vf${id.slice(0, 30)}`,
    videoTitle: 'VERIFY_FINISHED',
    fileName: 'verify-finished.mp4',
    posterPath: null,
    platform: 'QUARK',
    duration: 100,
    position: 95
  })
  try {
    const actual = await new UserPlayHistoryRepository().findUnfinishedByUser(sample.userId, 100)
    const excluded = !actual.some((r) => r.id === id)
    const created = !!(await UserPlayHistory.findByPk(id))
    console.log(JSON.stringify({ insertedId: id, excludedFromUnfinished: excluded, existsInTable: created }, null, 2))
    if (!excluded || !created) process.exitCode = 1
  } finally {
    await UserPlayHistory.destroy({ where: { id } })
    const cleaned = !(await UserPlayHistory.findByPk(id))
    console.log(JSON.stringify({ cleanedUp: cleaned }))
    if (!cleaned) process.exitCode = 1
  }
  await seq.close()
}

main().catch(async (err) => {
  console.error(err)
  await seq.close().catch(() => undefined)
  process.exitCode = 1
})
