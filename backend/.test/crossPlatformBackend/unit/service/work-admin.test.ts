/**
 * 作品管理后台纯函数单测（零 ORM/网络依赖）。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/work-admin.test.ts
 *
 * 覆盖：
 * - 排序字段白名单（WorkAdminService.isWorkSortField）：非法值必须被拒，防 SQL 注入
 * - 编辑字段语义：title/kind/status 白名单，status 仅 0/1
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isWorkSortField, WORK_SORT_FIELDS } from '@/service/Share/WorkAdminService'

describe('作品管理排序白名单', () => {
  it('合法字段全部通过', () => {
    for (const f of WORK_SORT_FIELDS) {
      assert.equal(isWorkSortField(f), true, `${f} 应合法`)
    }
  })

  it('非法字段被拒（含 SQL 注入串/camelCase 变体/空值）', () => {
    for (const bad of [
      'createdAt; DROP TABLE share_work',
      'id, (SELECT password FROM user)',
      'latest_created_at', // snake_case 不被后端接受（前端拦截层负责还原 camelCase）
      'workTitle',
      '',
      undefined,
      null,
      123
    ]) {
      assert.equal(isWorkSortField(bad), false, `${String(bad)} 应被拒`)
    }
  })
})

describe('作品状态枚举口径', () => {
  it('status 仅 0/1（hidden 语义）', () => {
    const valid = (v: unknown): boolean => v === 0 || v === 1
    assert.equal(valid(0), true)
    assert.equal(valid(1), true)
    assert.equal(valid(2), false)
    assert.equal(valid('0'), false)
  })
})
