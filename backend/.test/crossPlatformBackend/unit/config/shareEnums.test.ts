/**
 * shareEnums 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * Share 业务域枚举与派生纯函数（枚举完整性/映射关系断言）：
 * ① LABELS 与契约真源键集一致（SHARE_PLATFORM_LABELS 覆盖 SHARE_PLATFORMS 全部平台）；
 * ② REPORT_STATUS_LABELS 覆盖 REPORT_STATUS 全部状态值；
 * ③ PUBLIC_SOURCE_TYPES ⊆ SHARE_SOURCE_TYPE 值域且非空；
 * ④ detectPlatform 全平台识别（12 平台样例 + 未知 URL 兜底 OTHER + OTHER 跳过）；
 * ⑤ shareSourceLabel：已知映射 / 未登记原样透出 / 空值兜底 '其他'；
 * ⑥ TREE_CAPABLE_PLATFORMS / SHARE_SOURCES / META_SOURCES / NOT_FOUND_RETRY_MS 契约。
 *
 * 纯枚举+正则识别，秒级；守卫兜底。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/shareEnums.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  SHARE_PLATFORMS,
  SHARE_PLATFORM_LABELS,
  SHARE_SOURCE_TYPE,
  SHARE_STATUS,
  LINK_STATUS,
  REPORT_STATUS,
  REPORT_TYPE,
  REPORT_STATUS_LABELS,
  PUBLIC_SOURCE_TYPES,
  TREE_CAPABLE_PLATFORMS,
  SHARE_SOURCES,
  SHARE_SOURCE_LABELS,
  shareSourceLabel,
  PLATFORM_PATTERNS,
  PLATFORM_SEARCH_SUFFIX,
  detectPlatform,
  META_SOURCES,
  NOT_FOUND_RETRY_MS,
  TMDB_GENRE_WHITELIST
} from '../../../../apps/crossPlatformBackend/src/config/shareEnums'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯枚举测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① SHARE_PLATFORM_LABELS 覆盖 SHARE_PLATFORMS 全部平台键（契约真源一致性）', () => {
  const platformKeys = Object.values(SHARE_PLATFORMS) as string[]
  assert.ok(platformKeys.length >= 12, '平台契约至少 12 个（现状 12）')
  const labelKeys = Object.keys(SHARE_PLATFORM_LABELS)
  for (const key of platformKeys) {
    assert.ok(labelKeys.includes(key), `平台 ${key} 缺展示标签`)
    assert.ok(SHARE_PLATFORM_LABELS[key as keyof typeof SHARE_PLATFORM_LABELS].length > 0, `平台 ${key} 标签非空`)
  }
  assert.deepEqual(labelKeys.sort(), platformKeys.slice().sort(), '标签表不得出现契约外的漂移键')
})

test('② REPORT_STATUS_LABELS 覆盖 REPORT_STATUS 全部状态值（0/1/2）', () => {
  const statusValues = Object.values(REPORT_STATUS) as number[]
  assert.deepEqual(statusValues.slice().sort(), [0, 1, 2])
  for (const status of statusValues) {
    assert.ok(typeof REPORT_STATUS_LABELS[status as keyof typeof REPORT_STATUS_LABELS] === 'string', `状态 ${status} 缺标签`)
  }
})

test('③ PUBLIC_SOURCE_TYPES ⊆ SHARE_SOURCE_TYPE 值域且含 CRAWL/IMPORT（C 端公开口径）', () => {
  const allSources = Object.values(SHARE_SOURCE_TYPE) as string[]
  assert.ok(PUBLIC_SOURCE_TYPES.length > 0)
  for (const t of PUBLIC_SOURCE_TYPES) {
    assert.ok(allSources.includes(t), `${t} 应在契约值域内`)
  }
  assert.ok(PUBLIC_SOURCE_TYPES.includes(SHARE_SOURCE_TYPE.CRAWL))
  assert.ok(PUBLIC_SOURCE_TYPES.includes(SHARE_SOURCE_TYPE.IMPORT))
})

test('④ detectPlatform：全平台 URL 样例命中 + 未知兜底 OTHER + 协议头锚定 MAGNET', () => {
  const samples: Array<[string, string]> = [
    ['https://www.alipan.com/s/xxxx', 'ALIYUN'],
    ['https://www.aliyundrive.com/s/xxxx', 'ALIYUN'],
    ['https://pan.quark.cn/s/xxxx', 'QUARK'],
    ['https://pan.baidu.com/s/xxxx', 'BAIDU'],
    ['https://115.com/s/xxxx', 'PAN_115'],
    ['https://115cdn.com/s/xxxx', 'PAN_115'],
    ['https://lanzoux.com/xxxx', 'LANZOU'],
    ['https://www.123pan.com/s/xxxx', 'PAN_123'],
    ['https://www.123912.com/s/xxxx', 'PAN_123'],
    ['https://cloud.189.cn/t/xxxx', 'TIANYI'],
    ['https://caiyun.139.com/m/i?xxxx', 'CMCC'],
    ['https://yun.139.com/xxxx', 'CMCC'],
    ['magnet:?xt=urn:btih:xxxx', 'MAGNET'],
    ['ed2k://|file|xxxx', 'MAGNET'],
    ['https://1drv.ms/u/s!xxxx', 'ONEDRIVE'],
    ['https://onedrive.live.com/xxxx', 'ONEDRIVE'],
    ['https://drive.google.com/file/d/xxxx', 'GOOGLE']
  ]
  for (const [url, expected] of samples) {
    assert.equal(detectPlatform(url), expected, `${url} 应识别为 ${expected}`)
  }
  assert.equal(detectPlatform('https://example.com/not-a-pan'), 'OTHER', '未知 URL 兜底 OTHER')
  // 顺序敏感：detectPlatform 按序 test 且跳过 OTHER，OTHER 兜底仅在没有其它平台命中时
  const otherPattern = PLATFORM_PATTERNS.OTHER
  assert.equal(otherPattern.source, '.*', 'OTHER 模式为全匹配兜底')
})

test('⑤ shareSourceLabel：已知映射 / 未登记原样透出 / 空值兜底 其他', () => {
  assert.equal(shareSourceLabel('telegram'), 'TG频道监听')
  assert.equal(shareSourceLabel('page_html'), 'TG频道搜索')
  assert.equal(shareSourceLabel('search_text'), 'TG搜索标题行')
  assert.equal(shareSourceLabel('search_url'), '搜索直链')
  assert.equal(shareSourceLabel('unknown'), '其他')
  assert.equal(shareSourceLabel('never-registered'), 'never-registered', '未登记原样透出（防枚举漂移丢信息）')
  assert.equal(shareSourceLabel(null), '其他')
  assert.equal(shareSourceLabel(undefined), '其他')
  assert.equal(shareSourceLabel(''), '其他')
  // SHARE_SOURCE_LABELS 键集 = SHARE_SOURCES ∪ {unknown}
  assert.deepEqual(Object.keys(SHARE_SOURCE_LABELS).sort(), [...SHARE_SOURCES, 'unknown'].sort())
})

test('⑥ 契约常量：TREE_CAPABLE / SHARE_SOURCES / META_SOURCES / NOT_FOUND_RETRY_MS / 搜索后缀 / TMDB 类型白名单', () => {
  assert.deepEqual(TREE_CAPABLE_PLATFORMS.slice().sort(), ['ALIYUN', 'BAIDU', 'QUARK'], '树能力白名单与探测器对齐')
  assert.deepEqual(SHARE_SOURCES.slice().sort(), ['page_html', 'search_text', 'search_url', 'telegram'].sort())
  assert.deepEqual(
    META_SOURCES.slice(),
    ['tmdb', 'anilist', 'bangumi', 'game', 'googlebooks', 'douban', 'youku'],
    '元数据来源单一数组（前端镜像由 parity 测试机器校验）'
  )
  assert.equal(NOT_FOUND_RETRY_MS, 7 * 24 * 3600 * 1000, 'notFound 重查窗口 7 天')
  assert.ok(Object.keys(PLATFORM_SEARCH_SUFFIX).length === 3, '平台名搜索后缀仅三个平台（Partial 语义）')
  assert.ok(TMDB_GENRE_WHITELIST.length >= 20, 'TMDB 类型白名单规模合理')
  assert.equal(new Set(TMDB_GENRE_WHITELIST).size, TMDB_GENRE_WHITELIST.length, '类型白名单无重复')
  // 契约真源 re-export 冒烟：SHARE_STATUS / LINK_STATUS / REPORT_TYPE 非空对象
  assert.ok(Object.keys(SHARE_STATUS).length > 0)
  assert.ok(Object.keys(LINK_STATUS).length > 0)
  assert.ok(Object.keys(REPORT_TYPE).length > 0)
})
