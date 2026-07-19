/**
 * Share 业务域 migration 文件加载测试
 *
 * Story: 1.1-db-migration (Task 6 验证)
 * 范围：migration 文件可被 require + 导出 up/down + 7 张表名引用正确
 *
 * 注意：DDL 实际跑通需要 MySQL，在本地 dev 环境验证（pnpm adminBackend:dev）
 * 本测试仅验证模块加载 + 结构正确，不执行实际 DDL
 *
 * 运行：node --test src/services/.test/migrationShareLoader.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import shareMigration from '../../migrations/2026-07-17-001-share'

describe('Share Migration 文件结构', () => {
  it('应有 up 方法', () => {
    assert.equal(typeof shareMigration.up, 'function')
  })

  it('应有 down 方法', () => {
    assert.equal(typeof shareMigration.down, 'function')
  })

  it('应引用所有 7 张表（up 体内字符串）', () => {
    const upSource = shareMigration.up.toString()
    const expectedTables = [
      'shareCategory',
      'shareTag',
      'share',
      'shareFavorite',
      'shareLike',
      'shareComment',
      'shareReport'
    ]
    for (const table of expectedTables) {
      assert.ok(upSource.includes(`createTable('${table}'`), `up 应创建表 ${table}`)
    }
  })

  it('应包含 9 条关键索引', () => {
    const upSource = shareMigration.up.toString()
    const expectedIndexes = [
      'idx_shareCategory_order',
      'idx_shareTag_useCount',
      'idx_share_userId',
      'idx_share_categoryId',
      'idx_share_platform',
      'idx_share_status_createdAt',
      'idx_share_title',
      'uk_shareFavorite_userId_shareId',
      'uk_shareLike_userId_shareId',
      'idx_shareComment_shareId_createdAt',
      'idx_shareReport_status_createdAt'
    ]
    for (const idx of expectedIndexes) {
      assert.ok(upSource.includes(idx), `up 应创建索引 ${idx}`)
    }
  })

  it('down 应按依赖反序 drop 7 张表', () => {
    const downSource = shareMigration.down.toString()
    const dropOrder = [
      'shareReport',
      'shareComment',
      'shareLike',
      'shareFavorite',
      'share',
      'shareTag',
      'shareCategory'
    ]
    let lastPos = -1
    for (const table of dropOrder) {
      const pos = downSource.indexOf(`dropTable('${table}'`)
      assert.ok(pos > -1, `down 应 drop ${table}`)
      assert.ok(pos > lastPos, `down 应按依赖反序 drop：${table} 应在 ${dropOrder.join(' → ')} 顺序中`)
      lastPos = pos
    }
  })
})