/**
 * 前后端契约共享包冒烟校验（C02 契约治理批次改造）
 *
 * 背景：SHARE_STATUS / SHARE_SOURCE_TYPE / LINK_STATUS / REPORT_TYPE / REPORT_STATUS /
 * BLOG_CATEGORIES / SHARE_PLATFORMS / WORKFLOW 运行态 / WS topic 前缀的真源已迁入
 * shared/contracts（@zandian/contracts），backend 与 frontApps 通过 package.json link: 引用
 * 同一份字面值——旧版「两端源码文本对照防漂移」失去意义，本测试升级为共享包冒烟断言：
 *   1) 共享包关键枚举值正确（防误改真源）；
 *   2) 两端 re-export 链路有效（前端 constants/share·blog·workflow、@pkg/config 与
 *      后端 config/shareEnums·blogEnums·workflowEnums import 到的值与共享包一致）；
 *   3) 后端 eventKey 白名单/构造/解析行为与迁移前完全一致（含 meta-enrich 不入白名单）。
 *
 * 被加载的后端文件均为纯常量/纯函数模块（config/shareEnums·blogEnums·workflowEnums、
 * realtime/eventKey），无 node/sequelize 依赖，vitest 可安全直载。
 *
 * 运行：cd frontApps/apps/admin && pnpm exec vitest run ../../../.test/frontApps/unit/
 */
import { describe, expect, it } from 'vitest'
import {
  BLOG_CATEGORIES,
  LINK_STATUS,
  REPORT_STATUS,
  REPORT_TYPE,
  RUN_STATUS,
  SHARE_PLATFORMS,
  SHARE_SOURCE_TYPE,
  SHARE_STATUS,
  STEP_STATUS,
  WS_EVENT,
  buildEventKey
} from '@zandian/contracts'

// 后端 re-export 链路（相对路径直载，fs.allow 已放行 backend src）
import {
  LINK_STATUS as BE_LINK_STATUS,
  REPORT_STATUS as BE_REPORT_STATUS,
  SHARE_SOURCE_TYPE as BE_SHARE_SOURCE_TYPE,
  SHARE_STATUS as BE_SHARE_STATUS
} from '../../../backend/apps/crossPlatformBackend/src/config/shareEnums'
import { BLOG_CATEGORIES as BE_BLOG_CATEGORIES, isBlogCategory } from '../../../backend/apps/crossPlatformBackend/src/config/blogEnums'
import { RUN_STATUS as BE_RUN_STATUS, STEP_STATUS as BE_STEP_STATUS } from '../../../backend/apps/crossPlatformBackend/src/config/workflowEnums'
import { createShareLinkCheckEventKey, createUserMessageEventKey, isAllowedEventKey, parseEventKey } from '../../../backend/apps/crossPlatformBackend/src/realtime/eventKey'

// 前端 re-export 链路（~admin = apps/admin/src）
import { BLOG_CATEGORIES as FE_BLOG_CATEGORIES, blogCategoryName } from '~admin/constants/blog'
import { RUN_STATUS as FE_RUN_STATUS, STEP_STATUS as FE_STEP_STATUS } from '~admin/constants/workflow'
import {
  LINK_STATUS as FE_LINK_STATUS,
  SHARE_SOURCE_TYPE as FE_SHARE_SOURCE_TYPE,
  SHARE_STATUS as FE_SHARE_STATUS,
  WS_TOPIC_PREFIX,
  taskEventKey
} from '~admin/constants/share'
import { LINK_STATUS as PKG_CONFIG_LINK_STATUS, PLATFORM_LABELS } from '@pkg/config'

describe('共享契约包冒烟（@zandian/contracts）', () => {
  it('共享包关键枚举字面值正确', () => {
    expect(SHARE_STATUS).toEqual({ ONLINE: 0, OFFLINE: 1, DELETED: 2 })
    expect(SHARE_SOURCE_TYPE).toEqual({ MANUAL: 'manual', CRAWL: 'crawl', IMPORT: 'import' })
    expect(LINK_STATUS).toEqual({ UNCHECKED: 0, VALID: 1, INVALID: 2, ERROR: 3 })
    expect(REPORT_TYPE).toEqual({ INFRINGEMENT: 'infringement' })
    expect(REPORT_STATUS).toEqual({ PENDING: 0, HANDLED: 1, IGNORED: 2 })
    expect(RUN_STATUS).toEqual({ RUNNING: 'running', SUCCESS: 'success', FAILED: 'failed', CANCELLED: 'cancelled' })
    expect(STEP_STATUS).toEqual({ RUNNING: 'running', SUCCESS: 'success', ERROR: 'error', SKIPPED: 'skipped' })
    expect(BLOG_CATEGORIES.map((c) => c.key)).toEqual(['resource', 'tutorial', 'tech', 'product', 'essay'])
    expect(BLOG_CATEGORIES.map((c) => c.name)).toEqual(['网盘资源', '教程', '技术分享', '产品动态', '随笔'])
    expect(SHARE_PLATFORMS).toHaveLength(12)
    expect([...SHARE_PLATFORMS]).toEqual(
      expect.arrayContaining(['ALIYUN', 'QUARK', 'BAIDU', 'PAN_115', 'LANZOU', 'PAN_123', 'TIANYI', 'CMCC', 'MAGNET', 'ONEDRIVE', 'GOOGLE', 'OTHER'])
    )
  })

  it('WS_EVENT 十个前缀全集与 buildEventKey 拼装正确', () => {
    expect(WS_EVENT).toEqual({
      PAN_CRAWL: 'pan-crawl',
      WORKFLOW_RUN: 'workflow:run',
      SHARE_LINK_CHECK: 'share:link-check',
      SHARE_TMDB_ENRICH: 'share:tmdb-enrich',
      SHARE_FILE_TREE_REFRESH: 'share:file-tree-refresh',
      SHARE_EXCEL_IMPORT: 'share:excel-import',
      SHARE_ITEM_ENRICH: 'share:item-enrich',
      SHARE_AI_REVIEW: 'share:ai-review',
      SHARE_META_ENRICH: 'share:meta-enrich',
      USER_MESSAGE: 'user-message'
    })
    expect(buildEventKey(WS_EVENT.SHARE_LINK_CHECK, 'j1', 'progress')).toBe('share:link-check:j1:progress')
    expect(buildEventKey(WS_EVENT.PAN_CRAWL, 'task:t1', 'status')).toBe('pan-crawl:task:t1:status')
    expect(buildEventKey(WS_EVENT.USER_MESSAGE, 'u1')).toBe('user-message:u1')
    expect(buildEventKey(WS_EVENT.WORKFLOW_RUN, '42')).toBe('workflow:run:42')
  })

  it('后端 config 三文件 re-export 链路与共享包值一致', () => {
    expect(BE_SHARE_STATUS).toEqual(SHARE_STATUS)
    expect(BE_SHARE_SOURCE_TYPE).toEqual(SHARE_SOURCE_TYPE)
    expect(BE_LINK_STATUS).toEqual(LINK_STATUS)
    expect(BE_REPORT_STATUS).toEqual(REPORT_STATUS)
    expect(BE_BLOG_CATEGORIES).toEqual(BLOG_CATEGORIES)
    expect(BE_RUN_STATUS).toEqual(RUN_STATUS)
    expect(BE_STEP_STATUS).toEqual(STEP_STATUS)
    // 后端守卫函数依赖共享枚举可用
    expect(isBlogCategory('tech')).toBe(true)
    expect(isBlogCategory('nope')).toBe(false)
  })

  it('后端 eventKey 白名单/构造/解析行为不变（9 种白名单前缀 + meta-enrich 仍不入白名单）', () => {
    // 9 种白名单前缀的样例 key 全部被接受
    expect(isAllowedEventKey('pan-crawl:task:t1:status')).toBe(true)
    expect(isAllowedEventKey('pan-crawl:task:t1:resource')).toBe(true)
    expect(isAllowedEventKey('workflow:run:42')).toBe(true)
    expect(isAllowedEventKey('share:link-check:j1:progress')).toBe(true)
    expect(isAllowedEventKey('share:tmdb-enrich:j1:finished')).toBe(true)
    expect(isAllowedEventKey('share:file-tree-refresh:j1:progress')).toBe(true)
    expect(isAllowedEventKey('share:excel-import:j1:progress')).toBe(true)
    expect(isAllowedEventKey('share:item-enrich:j1:finished')).toBe(true)
    expect(isAllowedEventKey('share:ai-review:9:progress')).toBe(true)
    expect(isAllowedEventKey('user-message:u1')).toBe(true)
    // meta-enrich 构造函数在用但历史上有意不入白名单（迁移前后行为一致）
    expect(isAllowedEventKey('share:meta-enrich:j1:progress')).toBe(false)
    // 非法 key 拒绝
    expect(isAllowedEventKey('bogus')).toBe(false)
    expect(isAllowedEventKey('share:link-check:j1:bogus')).toBe(false)
    // 构造函数拼装值不变
    expect(createShareLinkCheckEventKey('j1', 'progress')).toBe('share:link-check:j1:progress')
    expect(createUserMessageEventKey('u1')).toBe('user-message:u1')
    // 解析结构不变
    expect(parseEventKey('share:link-check:j1:progress')).toEqual({ namespace: 'share-link-check', jobId: 'j1', event: 'progress' })
    expect(parseEventKey('pan-crawl:task:t1:status')).toEqual({ namespace: 'pan-crawl', taskId: 't1', event: 'status' })
    expect(parseEventKey('user-message:u1')).toBeNull()
  })

  it('前端 constants 与 @pkg/config re-export 链路有效（与共享包同一对象）', () => {
    // toBe 断言同一模块实例——证明前端链路真指向共享包单例而非值拷贝
    expect(FE_SHARE_STATUS).toBe(SHARE_STATUS)
    expect(FE_SHARE_SOURCE_TYPE).toBe(SHARE_SOURCE_TYPE)
    expect(FE_LINK_STATUS).toBe(LINK_STATUS)
    expect(PKG_CONFIG_LINK_STATUS).toBe(LINK_STATUS)
    expect(FE_BLOG_CATEGORIES).toBe(BLOG_CATEGORIES)
    expect(FE_RUN_STATUS).toBe(RUN_STATUS)
    expect(FE_STEP_STATUS).toBe(STEP_STATUS)
    // 前端派生件仍然可用
    expect(blogCategoryName('tech')).toBe('技术分享')
    expect(PLATFORM_LABELS.QUARK).toBe('夸克网盘')
    expect(WS_TOPIC_PREFIX.linkCheck).toBe('share:link-check')
    expect(taskEventKey.linkCheck('j1', 'progress')).toBe('share:link-check:j1:progress')
    expect(taskEventKey.aiReview('9', 'finished')).toBe('share:ai-review:9:finished')
  })
})
