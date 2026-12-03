/**
 * P0-1 代码层可观测性单测（方案 §1.5）
 *
 * 覆盖：
 *   ① TgChannelProvider.search 400 + body → 抛错信息含频道/状态码/响应体片段（不再静默当空结果）
 *   ② 200 正常路径回归（改动未破坏解析）
 *   ③ 错误体截断 200 字符，防日志膨胀
 *   ④ 中文 query 经 URLSearchParams 编码后，在 Worker sortedQueryString 语义下与签名串一致
 *   ⑤ proxySigner resolveProxySecret DB 异常时返回 null（原因入日志，不抛、不泄密钥）
 *
 * 手法：CronConfigRepository.getJson 就地补丁（测试密钥 'a'*64，绝不用生产值）；
 *       clearProxySecretCache 消除 5min 内存缓存跨用例污染。
 * 运行：cd backend/apps/crossPlatformBackend && tsx --test ../../.test/crossPlatformBackend/unit/service/tg-observability.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { TgChannelProvider } from '../../../../apps/crossPlatformBackend/src/service/PanCrawl/search/tgChannelProvider'
import {
  computeSignature,
  resolveProxySecret,
  clearProxySecretCache
} from '../../../../apps/crossPlatformBackend/src/service/Share/MetaProvider/proxySigner'
import CronConfigRepository from '../../../../apps/crossPlatformBackend/src/repository/CronConfigRepository'

const TEST_SECRET = 'a'.repeat(64)
const MIRROR = 'https://tg.fight4beauty.com'

const originalGetJson = CronConfigRepository.prototype.getJson
before(() => {
  CronConfigRepository.prototype.getJson = (async function <T>(key: string, defaultValue: T): Promise<T> {
    if (key === 'proxy_secret') return TEST_SECRET as unknown as T
    if (key === 'telegramChannelMirror') return MIRROR as unknown as T
    return defaultValue
  }) as typeof CronConfigRepository.prototype.getJson
  clearProxySecretCache()
})
after(() => {
  CronConfigRepository.prototype.getJson = originalGetJson
  clearProxySecretCache()
})

function makeProvider(fetchImpl: typeof fetch): TgChannelProvider {
  return new TgChannelProvider({ channels: ['Netdisk_Movies'], mirrorBase: MIRROR, fetchImpl })
}

function fakeFetch(body: string, status: number): typeof fetch {
  return (async () => new Response(body, { status })) as typeof fetch
}

test('search 400：抛错含频道/状态码/响应体片段，不再静默当空结果', async () => {
  const body = '{"error":"unknown host","detail":"tg.fight4beauty.com missing in HOST_UPSTREAM"}'
  const provider = makeProvider(fakeFetch(body, 400))
  await assert.rejects(
    () => provider.search('向往的冒险', 1),
    (err: Error) => {
      assert.match(err.message, /Netdisk_Movies/)
      assert.match(err.message, /HTTP 400/)
      assert.match(err.message, /unknown host/)
      return true
    }
  )
})

test('search 200：正常路径不抛错（回归守卫）', async () => {
  const provider = makeProvider(fakeFetch('<html><body>ok</body></html>', 200))
  const page = await provider.search('test', 1)
  assert.equal(page.page, 1)
  assert.deepEqual(page.results, [])
})

test('错误响应体截断到 200 字符（防日志膨胀）', async () => {
  const tail = 'SHOULD_NOT_APPEAR'
  const provider = makeProvider(fakeFetch('x'.repeat(400) + tail, 400))
  await assert.rejects(
    () => provider.search('test', 1),
    (err: Error) => {
      assert.ok(!err.message.includes(tail), '尾标记不应出现在截断后的错误体')
      assert.ok(err.message.length < 280, `错误信息过长: ${err.message.length}`)
      return true
    }
  )
})

test('中文 query 在 Worker sortedQueryString 语义下签名一致', () => {
  const q = '向往的冒险'
  const requestQs = new URLSearchParams({ q })
  // 模拟 Worker 端 URL.searchParams 解码
  const workerDecoded = new URLSearchParams(requestQs.toString())
  assert.equal(workerDecoded.get('q'), q)

  const sortedQuery = [...workerDecoded.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
  assert.equal(sortedQuery, `q=${q}`)

  const sig = computeSignature(TEST_SECRET, 'GET', '/s/Netdisk_Movies', sortedQuery, 1796277910823)
  assert.match(sig, /^[0-9a-f]{64}$/)
})

test('resolveProxySecret DB 异常：返回 null 且不泄露密钥', async () => {
  const saved = CronConfigRepository.prototype.getJson
  CronConfigRepository.prototype.getJson = (async () => {
    throw new Error('DB_DOWN_TEST')
  }) as typeof CronConfigRepository.prototype.getJson
  clearProxySecretCache()
  try {
    assert.equal(await resolveProxySecret(), null)
  } finally {
    CronConfigRepository.prototype.getJson = saved
    clearProxySecretCache()
  }
})
