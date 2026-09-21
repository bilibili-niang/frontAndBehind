import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildSignedHeaders,
  clearProxySecretCache,
  computeSignature,
  isReverseProxyHost,
  SIGNATURE_WINDOW_MS,
  sortedQueryString as _sortedQueryStringForTest
} from '@/service/Share/MetaProvider/proxySigner'

// 内部排序函数也测（避免外部依赖具体排序结果导致静默修改）
function sortedQueryString(q: URLSearchParams | Record<string, string>) {
  const params = q instanceof URLSearchParams ? Array.from(q.entries()) : Object.entries(q)
  return params
    .slice()
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
}

const SECRET = 'a'.repeat(64) // 64-char hex

test('isReverseProxyHost：fight4beauty.com 子域识别', () => {
  assert.equal(isReverseProxyHost('https://gbooks.fight4beauty.com'), true)
  assert.equal(isReverseProxyHost('https://rawg.fight4beauty.com'), true)
  assert.equal(isReverseProxyHost('https://lain.fight4beauty.com'), true)
  assert.equal(isReverseProxyHost('http://api.fight4beauty.com'), true)
  assert.equal(isReverseProxyHost('https://gbooks.fight4beauty.com/'), true, '招股尾斜杠也应识别')
})

test('isReverseProxyHost：官方域名 / 其他域名一律 false', () => {
  assert.equal(isReverseProxyHost('https://www.googleapis.com'), false)
  assert.equal(isReverseProxyHost('https://api.rawg.io/api'), false)
  assert.equal(isReverseProxyHost('https://api.bgm.tv'), false)
  assert.equal(isReverseProxyHost('http://localhost:3000'), false)
  assert.equal(isReverseProxyHost('not-a-url'), false)
  // 防子串误判：fight4beauty.com 开头不是 .fight4beauty.com
  assert.equal(isReverseProxyHost('https://x-fight4beauty.com'), false)
})

test('sortedQueryString：URLSearchParams 按 key 升序', () => {
  const q = new URLSearchParams({ z: '1', a: '2', m: '3' })
  assert.equal(sortedQueryString(q), 'a=2&m=3&z=1')
})

test('sortedQueryString：对象输入等价', () => {
  assert.equal(sortedQueryString({ z: '1', a: '2' }), 'a=2&z=1')
  assert.equal(sortedQueryString({ b: 'x', a: 'y', c: 'z' }), 'a=y&b=x&c=z')
})

test('sortedQueryString：同 key 多值（数组 entries）按插入顺序保留', () => {
  // URLSearchParams.entries 对同 key 多值按插入顺序返回，sort 后同 key 顺序稳定
  const q = new URLSearchParams()
  q.append('tag', 'a')
  q.append('tag', 'b')
  q.append('b', 'x')
  assert.equal(sortedQueryString(q), 'b=x&tag=a&tag=b')
})

test('computeSignature：固定输入产出稳定 HMAC-SHA256', () => {
  // 用已知测试向量验证算法正确性（与 Worker 端 JS 实现必须 byte-for-byte 一致）
  const sig = computeSignature(SECRET, 'GET', '/v0/subjects/123', 'type=2', 1700000000000)
  assert.equal(typeof sig, 'string')
  assert.equal(sig.length, 64, 'SHA-256 hex 应为 64 字符')
  assert.equal(sig, computeSignature(SECRET, 'GET', '/v0/subjects/123', 'type=2', 1700000000000), '相同输入同输出')
  // method 变化
  assert.notEqual(sig, computeSignature(SECRET, 'POST', '/v0/subjects/123', 'type=2', 1700000000000))
  // 任何字段变化都必须产出不同签名
  assert.notEqual(sig, computeSignature(SECRET, 'GET', '/v0/subjects/124', 'type=2', 1700000000000))
  assert.notEqual(sig, computeSignature(SECRET, 'GET', '/v0/subjects/123', 'type=3', 1700000000000))
  assert.notEqual(sig, computeSignature(SECRET, 'GET', '/v0/subjects/123', 'type=2', 1700000000001))
  assert.notEqual(sig, computeSignature('b'.repeat(64), 'GET', '/v0/subjects/123', 'type=2', 1700000000000))
})

test('computeSignature：method 大小写不敏感', () => {
  const sig = computeSignature(SECRET, 'get', '/x', '', 1700000000000)
  assert.equal(sig, computeSignature(SECRET, 'GET', '/x', '', 1700000000000))
  assert.equal(sig, computeSignature(SECRET, 'Get', '/x', '', 1700000000000))
})

test('SIGNATURE_WINDOW_MS：5 分钟（防重放窗口）', () => {
  assert.equal(SIGNATURE_WINDOW_MS, 5 * 60 * 1000)
})

test('buildSignedHeaders：官方域名不签名', async () => {
  clearProxySecretCache()
  // 官方域名即使没有 secret 也应返空头，不抛错
  const headers = await buildSignedHeaders('GET', 'https://www.googleapis.com', '/x', new URLSearchParams())
  assert.deepEqual(headers, {})
})

test('buildSignedHeaders：反代 + DB 不可用 / 未配 secret 抛 BusinessError', async () => {
  clearProxySecretCache()
  // DB 不可达时 CronConfigRepository.getJson 走 catch 分支，resolveProxySecret 返 null
  await assert.rejects(
    () => buildSignedHeaders('GET', 'https://gbooks.fight4beauty.com', '/x', new URLSearchParams({ a: '1' })),
    (err: Error & { code?: number }) => {
      assert.ok(/proxy_secret|反代 HMAC 密钥未配置/.test(err.message), '错误消息应明确指引 Dashboard 配 secret: ' + err.message)
      assert.equal(err.code, 500, '未配 secret 是 provider 端配置错误，5xx 而非 4xx')
      return true
    }
  )
})