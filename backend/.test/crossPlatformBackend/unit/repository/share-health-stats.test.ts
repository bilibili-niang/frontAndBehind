/**
 * ShareRepository 健康度统计性能回归（2026-12-14）：
 * liveNoTree 与 byPlatform.hasTree 曾用 fileTree JSON 表达式，3.8 万行逐行 json_extract，
 * 生产慢日志实测 13.32s。hasTree 已是 STORED 生成列，必须直接读列，禁止回退到 JSON 解析。
 *
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env \
 *   -- tsx --test ../../.test/crossPlatformBackend/unit/repository/share-health-stats.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'

describe('ShareRepository 健康度统计 hasTree 生成列', () => {
  it('liveNoTree 用 hasTree=0 直判，不再解析 fileTree JSON', async () => {
    const repo = new ShareRepository()
    const countOpts: any[] = []
    ;(repo as any).model = {
      findAll: async () => [],
      count: async (opts: any) => {
        countOpts.push(opts)
        return 0
      }
    }

    await repo.collectHealthStats()

    const liveNoTree = countOpts.find((o) => Array.isArray(o?.where?.[Op.and]))
    assert.ok(liveNoTree, '必须存在 liveNoTree 的 count 调用')
    const literalNode = liveNoTree.where[Op.and][0]
    assert.equal(literalNode.val, '`share`.`hasTree` = 0')
    assert.ok(!JSON.stringify(liveNoTree.where).includes('fileTree'), '不得再出现 fileTree JSON 条件')
  })

  it('byPlatform 的 hasTree 聚合直接读生成列', async () => {
    const repo = new ShareRepository()
    const findAllOpts: any[] = []
    ;(repo as any).model = {
      findAll: async (opts: any) => {
        findAllOpts.push(opts)
        return []
      },
      count: async () => 0
    }

    await repo.collectHealthStats()

    const hasTreeAttr = findAllOpts[0]?.attributes?.find(
      (a: any) => Array.isArray(a) && a[1] === 'hasTree'
    )
    assert.ok(hasTreeAttr, 'byPlatform 必须包含 hasTree 聚合列')
    const serialized = JSON.stringify(hasTreeAttr)
    assert.ok(serialized.includes('hasTree'), '聚合必须引用 hasTree')
    assert.ok(!serialized.includes('JSON_EXTRACT'), '不得再出现 JSON_EXTRACT')
  })

  it('quarkNoFid 用 hasFid=0 直判，不再扫描 fileTree JSON', async () => {
    const repo = new ShareRepository()
    const countOpts: any[] = []
    ;(repo as any).model = {
      findAll: async () => [],
      count: async (opts: any) => {
        countOpts.push(opts)
        return 0
      }
    }

    await repo.countNoFidRows('QUARK')

    assert.equal(
      countOpts[0].where.val,
      "platform = 'QUARK' AND linkStatus IN (1, 0) AND deletedAt IS NULL AND hasFid = 0"
    )
    assert.ok(!JSON.stringify(countOpts[0].where).includes('fileTree'), '不得再扫描 fileTree')
  })
})
