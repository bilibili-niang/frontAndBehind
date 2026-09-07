/**
 * 迅雷资源硬删除脚本（不可逆操作，谨慎）
 *
 * ⚠️ 行为：
 * - 默认 dry-run：只统计 XUNLEI 行数 + 分布，**不删任何数据**
 * - 加 --confirm 才执行：DELETE FROM share WHERE platform = 'XUNLEI'（含已软删）
 * - 无任何备份（用户选择）
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/xunlei-purge.mts            # 统计预览
 *   npx tsx ../../../.temp/xunlei-purge.mts --confirm  # 真的删
 */

import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const backendRequire = createRequire(
  path.resolve(__dirname, '..', 'backend', 'package.json')
)

async function withDb<T>(fn: (seq: any) => Promise<T>): Promise<T> {
  const dotenv = backendRequire('dotenv')
  dotenv.config({
    path: path.resolve(
      __dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env'
    )
  })
  const { Sequelize } = backendRequire('sequelize')
  const seq = new Sequelize(
    process.env.DATABASE_NAME,
    process.env.USER_NAME,
    process.env.DATABASE_PASSWORD,
    {
      dialect: 'mysql',
      host: process.env.DATABASE_HOST || '127.0.0.1',
      port: Number(process.env.DATABASE_PORT) || 3306,
      logging: false,
    }
  )
  try {
    return await fn(seq)
  } finally {
    await seq.close()
  }
}

interface Stats {
  total: number
  byLinkStatus: Record<string, number>
  bySourceType: Record<string, number>
  byDeletedAt: { alive: number; softDeleted: number }
  oldest: string | null
  newest: string | null
  sampleUrls: string[]
}

async function gatherStats(): Promise<Stats> {
  return withDb(async (seq) => {
    const [all]: any[] = await seq.query(
      `SELECT id, title, url, linkStatus, sourceType, deletedAt, createdAt
       FROM share WHERE platform = 'XUNLEI'`
    )
    const byLinkStatus: Record<string, number> = {}
    const bySourceType: Record<string, number> = {}
    let alive = 0, softDeleted = 0
    let oldest: string | null = null
    let newest: string | null = null
    for (const r of all) {
      const ls = String(r.linkStatus ?? 'null')
      byLinkStatus[ls] = (byLinkStatus[ls] || 0) + 1
      const st = String(r.sourceType ?? 'null')
      bySourceType[st] = (bySourceType[st] || 0) + 1
      if (r.deletedAt) softDeleted++
      else alive++
      if (!oldest || String(r.createdAt) < oldest) oldest = r.createdAt
      if (!newest || String(r.createdAt) > newest) newest = r.createdAt
    }
    return {
      total: all.length,
      byLinkStatus,
      bySourceType,
      byDeletedAt: { alive, softDeleted },
      oldest,
      newest,
      sampleUrls: all.slice(0, 5).map(r => r.url),
    }
  })
}

async function hardDelete(): Promise<{ deleted: number }> {
  return withDb(async (seq) => {
    const [result]: any[] = await seq.query(
      `DELETE FROM share WHERE platform = 'XUNLEI'`
    )
    // mysql2 返回 OkPacket，affectedRows 在 result 中
    const deleted = (result && (result.affectedRows ?? result)) || 0
    return { deleted: typeof deleted === 'number' ? deleted : 0 }
  })
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const confirmed = args.includes('--confirm')

  console.log('[1/2] 统计 XUNLEI 行...')
  const stats = await gatherStats()

  console.log('')
  console.log('================ 统计结果 ================')
  console.log(`总数（含已软删）: ${stats.total}`)
  console.log(`  按 linkStatus: ${JSON.stringify(stats.byLinkStatus)}`)
  console.log(`  按 sourceType: ${JSON.stringify(stats.bySourceType)}`)
  console.log(`  按 deletedAt: alive=${stats.byDeletedAt.alive}  softDeleted=${stats.byDeletedAt.softDeleted}`)
  console.log(`  时间跨度: ${stats.oldest} ~ ${stats.newest}`)
  console.log(`  样例 URL（前 5）:`)
  for (const u of stats.sampleUrls) console.log(`    - ${u}`)
  console.log('==========================================')

  if (stats.total === 0) {
    console.log('\n没有 XUNLEI 行，无需删除。')
    return
  }

  if (!confirmed) {
    console.log('\n[!] DRY-RUN 模式：未传 --confirm，不删任何数据')
    console.log('    如确认硬删除，跑：npx tsx ../../../.temp/xunlei-purge.mts --confirm')
    return
  }

  console.log('\n[2/2] --confirm 已传，执行 DELETE FROM share WHERE platform = \'XUNLEI\' ...')
  const before = stats.total
  const { deleted } = await hardDelete()
  console.log(`    影响行数: ${deleted}`)

  console.log('\n[verify] 复查...')
  const after = await gatherStats()
  console.log(`    删除前: ${before} 行`)
  console.log(`    删除后: ${after.total} 行`)
  if (after.total === 0) {
    console.log('\n✓ 硬删除完成（不可逆，无备份）')
  } else {
    console.log(`\n⚠ 仍有 ${after.total} 行残留，DB 状态异常`)
    process.exitCode = 2
  }
}

main().catch(err => {
  console.error('脚本执行失败:', err?.message || err)
  process.exitCode = 1
})