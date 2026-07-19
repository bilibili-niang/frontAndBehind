/**
 * Share 业务域枚举常量单元测试
 *
 * Story: 1.1-db-migration (Task 6 验证)
 * 范围：config/shareEnums.ts 的可测逻辑（DDL migration 不可单测，在集成环境验证）
 *
 * 运行：node --test src/services/.test/shareEnums.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  SHARE_PLATFORMS,
  SHARE_PLATFORM_LABELS,
  SHARE_STATUS,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  COMMENT_STATUS,
  REPORT_STATUS,
  REPORT_THRESHOLD_AUTO_OFFLINE,
  PLATFORM_PATTERNS,
  detectPlatform,
  type SharePlatform
} from '../config/shareEnums'

describe('SHARE_PLATFORMS', () => {
  it('应包含 10 个平台', () => {
    assert.equal(SHARE_PLATFORMS.length, 10)
  })

  it('应包含主流网盘平台', () => {
    assert.ok(SHARE_PLATFORMS.includes('ALIYUN'))
    assert.ok(SHARE_PLATFORMS.includes('QUARK'))
    assert.ok(SHARE_PLATFORMS.includes('BAIDU'))
    assert.ok(SHARE_PLATFORMS.includes('XUNLEI'))
    assert.ok(SHARE_PLATFORMS.includes('PAN_115'))
    assert.ok(SHARE_PLATFORMS.includes('LANZOU'))
    assert.ok(SHARE_PLATFORMS.includes('PAN_123'))
    assert.ok(SHARE_PLATFORMS.includes('ONEDRIVE'))
    assert.ok(SHARE_PLATFORMS.includes('GOOGLE'))
    assert.ok(SHARE_PLATFORMS.includes('OTHER'))
  })

  it('每个平台应有中文标签', () => {
    for (const p of SHARE_PLATFORMS) {
      assert.ok(SHARE_PLATFORM_LABELS[p], `平台 ${p} 应有中文标签`)
    }
  })
})

describe('SHARE_STATUS', () => {
  it('应包含 3 个状态值', () => {
    assert.equal(SHARE_STATUS.ONLINE, 0)
    assert.equal(SHARE_STATUS.OFFLINE, 1)
    assert.equal(SHARE_STATUS.DELETED, 2)
  })
})

describe('REPORT_REASONS', () => {
  it('应包含 4 个原因', () => {
    assert.equal(REPORT_REASONS.PORN, 0)
    assert.equal(REPORT_REASONS.AD, 1)
    assert.equal(REPORT_REASONS.INFRINGE, 2)
    assert.equal(REPORT_REASONS.OTHER, 3)
  })

  it('每个原因应有中文标签', () => {
    assert.equal(REPORT_REASON_LABELS[0], '色情')
    assert.equal(REPORT_REASON_LABELS[1], '广告')
    assert.equal(REPORT_REASON_LABELS[2], '侵权')
    assert.equal(REPORT_REASON_LABELS[3], '其他')
  })
})

describe('REPORT_THRESHOLD_AUTO_OFFLINE', () => {
  it('阈值应为 10', () => {
    assert.equal(REPORT_THRESHOLD_AUTO_OFFLINE, 10)
  })
})

describe('detectPlatform', () => {
  const cases: Array<{ url: string; expected: SharePlatform }> = [
    { url: 'https://www.alipan.com/s/abc123', expected: 'ALIYUN' },
    { url: 'https://aliyundrive.com/s/xyz', expected: 'ALIYUN' },
    { url: 'https://pan.quark.cn/s/123', expected: 'QUARK' },
    { url: 'https://pan.baidu.com/s/abc?pwd=1234', expected: 'BAIDU' },
    { url: 'https://pan.xunlei.com/s/xxx', expected: 'XUNLEI' },
    { url: 'https://115.com/s/abc?password=1234', expected: 'PAN_115' },
    { url: 'https://wwwe.lanzou.com/abc', expected: 'LANZOU' },
    { url: 'https://www.123pan.com/s/abc.html', expected: 'PAN_123' },
    { url: 'https://1drv.ms/u/s/abc', expected: 'ONEDRIVE' },
    { url: 'https://drive.google.com/file/d/abc', expected: 'GOOGLE' },
    { url: 'https://unknown-disk.com/s/abc', expected: 'OTHER' }
  ]

  for (const { url, expected } of cases) {
    it(`应正确识别 ${expected}: ${url}`, () => {
      assert.equal(detectPlatform(url), expected)
    })
  }
})

describe('PLATFORM_PATTERNS', () => {
  it('应覆盖所有平台（含 OTHER 兜底）', () => {
    for (const p of SHARE_PLATFORMS) {
      assert.ok(PLATFORM_PATTERNS[p], `平台 ${p} 应有识别正则`)
    }
  })
})