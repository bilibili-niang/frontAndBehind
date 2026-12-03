/**
 * P0-2 管理端上架写边界守卫单测（partitionIllegalForOnline 纯函数，零 ORM/网络依赖）。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/share-online-guard.test.ts
 *
 * 覆盖 .docs/12-02/P0问题修复方案.md §2.4 的纯函数要点：
 * 空 ids / 不存在 id / 软删行（由调用方 paranoid:false 查得）/ 重复 id / 各审查状态不误伤。
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  partitionIllegalForOnline,
  ILLEGAL_REVIEW_STATUS,
  type ReviewStatusRow
} from '@/service/Share/ShareService/onlineGuard'

const row = (id: string, aiReviewStatus?: string | null): ReviewStatusRow => ({ id, aiReviewStatus })

describe('partitionIllegalForOnline — 上架写边界守卫', () => {
  it('常量语义固定为 offline_illegal（防手滑改成别的字面值）', () => {
    assert.equal(ILLEGAL_REVIEW_STATUS, 'offline_illegal')
  })

  it('空 ids → 两组都为空', () => {
    assert.deepEqual(partitionIllegalForOnline([], []), { okIds: [], blockedIds: [] })
  })

  it('全部违规 → 全进 blockedIds，okIds 为空', () => {
    const rows = [row('a', 'offline_illegal'), row('b', 'offline_illegal')]
    assert.deepEqual(partitionIllegalForOnline(['a', 'b'], rows), {
      okIds: [],
      blockedIds: ['a', 'b']
    })
  })

  it('混合 3 正常 + 1 违规 → 只拦截违规行，按请求顺序返回', () => {
    const rows = [
      row('ok1', 'passed'),
      row('bad', 'offline_illegal'),
      row('ok2', null),
      row('ok3', 'suspicious')
    ]
    assert.deepEqual(partitionIllegalForOnline(['ok1', 'bad', 'ok2', 'ok3'], rows), {
      okIds: ['ok1', 'ok2', 'ok3'],
      blockedIds: ['bad']
    })
  })

  it('非违规状态一律放行：passed/null/suspicious/failed/content_blocked/unbound/no_tree', () => {
    const statuses = ['passed', null, 'suspicious', 'failed', 'content_blocked', 'unbound', 'no_tree', undefined]
    const rows = statuses.map((s, i) => row(`id${i}`, s))
    const result = partitionIllegalForOnline(rows.map((r) => r.id), rows)
    assert.equal(result.blockedIds.length, 0)
    assert.equal(result.okIds.length, statuses.length)
  })

  it('严格相等守卫：大小写/空格不同的近似值不误判为违规', () => {
    const rows = [
      row('a', 'OFFLINE_ILLEGAL'),
      row('b', 'offline_illegal '),
      row('c', ' offline_illegal'),
      row('d', 'offline_illegalX')
    ]
    const result = partitionIllegalForOnline(['a', 'b', 'c', 'd'], rows)
    assert.equal(result.blockedIds.length, 0, '近似值必须放行，严格相等才拦截')
  })

  it('查不到的 id 归入 okIds（向后兼容：不存在行由后续 update/restore 自行决定 affected）', () => {
    const rows = [row('exist', 'passed')]
    assert.deepEqual(partitionIllegalForOnline(['exist', 'missing'], rows), {
      okIds: ['exist', 'missing'],
      blockedIds: []
    })
  })

  it('重复 id 只处理一次（按请求顺序去重）', () => {
    const rows = [row('a', 'offline_illegal'), row('b', 'passed')]
    assert.deepEqual(partitionIllegalForOnline(['b', 'a', 'a', 'b', 'b'], rows), {
      okIds: ['b'],
      blockedIds: ['a']
    })
  })

  it('软删行（paranoid:false 查得）同样能被拦截', () => {
    // 软删行与活行在本纯函数里无差别——调用方用 paranoid:false 查得即传入
    const rows = [row('soft-deleted', 'offline_illegal'), row('live', 'offline_illegal')]
    assert.deepEqual(partitionIllegalForOnline(['soft-deleted', 'live'], rows), {
      okIds: [],
      blockedIds: ['soft-deleted', 'live']
    })
  })
})
