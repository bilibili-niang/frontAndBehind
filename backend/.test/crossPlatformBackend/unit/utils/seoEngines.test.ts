/**
 * seo/engines 推送引擎参数守卫单测（Wave2 mu / 方案 §5 矩阵 utils）
 *
 * 只测触网前的参数守卫分支与结果聚合契约（任务口径：不发请求；守卫兜底——
 * 任何分支若意外发起 fetch，no-network 守卫立即拦截炸出）：
 * ① pushToBing：apiKey 空 / siteUrl 空 / urls 空 三分支；
 * ② pushToIndexNow：key 空 / host 空 / urls 空（空 urls 返回 status 200）；
 * ③ pushToYandex：oauthToken 空 / userId·hostId 空 / urls 空；
 * ④ pushToBaidu：token 空 / urls 空；
 * ⑤ pingGoogleSitemap：sitemapUrl 空。
 *
 * proxiesSigner 在 MetaProvider（svc 代理辖区），本文件不涉及。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/seoEngines.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { pushToBing } from '../../../../apps/crossPlatformBackend/src/utils/seo/engines/bing'
import { pushToIndexNow } from '../../../../apps/crossPlatformBackend/src/utils/seo/engines/indexnow'
import { pushToYandex } from '../../../../apps/crossPlatformBackend/src/utils/seo/engines/yandex'
import { pushToBaidu } from '../../../../apps/crossPlatformBackend/src/utils/seo/engines/baidu'
import { pingGoogleSitemap } from '../../../../apps/crossPlatformBackend/src/utils/seo/engines/googleSitemap'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：参数守卫分支全部在触网前 return，真实 fetch 若被误触立即炸出
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① pushToBing：apiKey 为空 → 全量 fail + BING_WEBMASTER_API_KEY is empty；siteUrl 为空同理；urls 空零消耗', async () => {
  const urls = ['https://zandian.fight4beauty.com/a', 'https://zandian.fight4beauty.com/b']

  const noKey = await pushToBing('', 'https://zandian.fight4beauty.com', urls)
  assert.deepEqual(
    { success: noKey.success, ok: noKey.ok, fail: noKey.fail },
    { success: 0, ok: 0, fail: urls.length },
    'apiKey 空按全量失败计'
  )
  assert.equal(noKey.errors?.[0]?.message, 'BING_WEBMASTER_API_KEY is empty')

  const noSite = await pushToBing('any-key', '', urls)
  assert.equal(noSite.fail, urls.length)
  assert.equal(noSite.errors?.[0]?.message, 'siteUrl is empty')

  const noUrls = await pushToBing('any-key', 'https://zandian.fight4beauty.com', [])
  assert.deepEqual({ success: noUrls.success, ok: noUrls.ok, fail: noUrls.fail }, { success: 0, ok: 0, fail: 0 })
  assert.equal(noUrls.errors, undefined, 'urls 空不产生失败详情')
})

test('② pushToIndexNow：key 空 / host 空 → 全量 fail + status 0；urls 空 → status 200 零消耗', async () => {
  const urls = ['https://zandian.fight4beauty.com/c']

  const noKey = await pushToIndexNow('', 'https://zandian.fight4beauty.com/key.txt', 'zandian.fight4beauty.com', urls)
  assert.equal(noKey.fail, urls.length)
  assert.equal(noKey.status, 0)
  assert.equal(noKey.message, 'INDEXNOW_KEY is empty')

  const noHost = await pushToIndexNow('a-key', undefined as unknown as string, '', urls)
  assert.equal(noHost.fail, urls.length)
  assert.equal(noHost.message, 'host is empty')

  const noUrls = await pushToIndexNow('a-key', 'https://zandian.fight4beauty.com/key.txt', 'zandian.fight4beauty.com', [])
  assert.deepEqual({ success: noUrls.success, ok: noUrls.ok, fail: noUrls.fail, status: noUrls.status }, { success: 0, ok: 0, fail: 0, status: 200 })
})

test('③ pushToYandex：oauthToken 空 → 全量 fail；userId/hostId 空 → 全量 fail；urls 空零消耗', async () => {
  const urls = ['https://zandian.fight4beauty.com/d', 'https://zandian.fight4beauty.com/e']

  const noToken = await pushToYandex('', 'uid', 'hid', urls, 0)
  assert.equal(noToken.fail, urls.length)
  assert.equal(noToken.errors?.[0]?.message, 'YANDEX_OAUTH_TOKEN is empty')

  const noIds = await pushToYandex('token', '', '', urls, 0)
  assert.equal(noIds.fail, urls.length)
  assert.equal(noIds.errors?.[0]?.message, 'userId/hostId is empty')

  const noUrls = await pushToYandex('token', 'uid', 'hid', [], 0)
  assert.deepEqual({ success: noUrls.success, ok: noUrls.ok, fail: noUrls.fail }, { success: 0, ok: 0, fail: 0 })
  assert.equal(noUrls.errors, undefined)
})

test('④ pushToBaidu：token 空 → 全量 fail + 提示；urls 空 → 零消耗', async () => {
  const urls = ['https://zandian.fight4beauty.com/f']

  const noToken = await pushToBaidu('zandian.fight4beauty.com', '', urls)
  assert.equal(noToken.fail, urls.length)
  assert.equal(noToken.message, 'BAIDU_PUSH_TOKEN is empty')

  const noUrls = await pushToBaidu('zandian.fight4beauty.com', 'token', [])
  assert.deepEqual({ success: noUrls.success, ok: noUrls.ok, fail: noUrls.fail }, { success: 0, ok: 0, fail: 0 })
})

test('⑤ pingGoogleSitemap：sitemapUrl 空 → { success:false, status:0 }', async () => {
  const res = await pingGoogleSitemap('', 1000)
  assert.deepEqual(res, { success: false, status: 0 })
})
