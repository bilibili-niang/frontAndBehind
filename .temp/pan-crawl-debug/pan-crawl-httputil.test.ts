/**
 * P2 收敛自测：utils/httpFetch + PanCrawl/constants 公共表 + RateLimitError
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx --test ../../../.temp/pan-crawl-httputil.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DESKTOP_UA,
  requestWithTimeout,
  fetchWithTimeout,
  detectCharset,
  decodeBody,
  extractHtmlTitle,
  RateLimitError
} from '../../backend/apps/crossPlatformBackend/src/utils/httpFetch'
import { PAN_CRAWL_JUNK_URL, PAN_CRAWL_PAN_HOST, PAN_CRAWL_PAN_HINT } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/constants'

// ---------- detectCharset ----------

test('detectCharset：Content-Type header 优先', () => {
  const buf = new TextEncoder().encode('<html><meta charset="utf-8"></html>')
  assert.equal(detectCharset('text/html; charset=GBK', buf), 'gbk')
})

test('detectCharset：无 header 回落 meta 标签（前 2KB）', () => {
  const buf = new TextEncoder().encode('<html><head><meta http-equiv="Content-Type" content="text/html; charset=gb2312" /></head>')
  assert.equal(detectCharset(null, buf), 'gb2312')
})

test('detectCharset：全无回落 utf-8 且统一小写', () => {
  assert.equal(detectCharset(null, new TextEncoder().encode('<html></html>')), 'utf-8')
  assert.equal(detectCharset('text/html; charset=UTF-8', new Uint8Array()), 'utf-8')
})

// ---------- decodeBody / extractHtmlTitle ----------

test('decodeBody：合法 charset 解码 + 非法回落 utf-8', () => {
  assert.equal(decodeBody(new TextEncoder().encode('你好'), 'utf-8'), '你好')
  assert.equal(decodeBody(new TextEncoder().encode('fallback'), 'not-a-charset'), 'fallback')
})

test('extractHtmlTitle：提取 + 压空白 + 无 title 返回空串', () => {
  assert.equal(extractHtmlTitle('<title>  纸牌屋   全集 </title>'), '纸牌屋 全集')
  assert.equal(extractHtmlTitle('<html></html>'), '')
})

// ---------- requestWithTimeout / fetchWithTimeout ----------

test('requestWithTimeout：超时 abort（挂起请求 100ms 超时）', async () => {
  // 替身模拟真 fetch 行为：监听 signal，abort 时以 AbortError 拒绝
  const hang = ((_url: any, init: any) => new Promise<Response>((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
  })) as typeof fetch
  await assert.rejects(
    requestWithTimeout('https://example.com', {}, 100, hang),
    (e: any) => e?.name === 'AbortError'
  )
})

test('requestWithTimeout：正常透传响应与自定义头', async () => {
  const fake = (async (_url: any, init: any) => {
    assert.equal((init.headers as any)['X-Token'], 'abc')
    assert.ok(init.signal, '应注入 AbortSignal')
    return new Response('ok')
  }) as typeof fetch
  const res = await requestWithTimeout('https://example.com', { headers: { 'X-Token': 'abc' } }, 1000, fake)
  assert.equal(res.status, 200)
})

test('fetchWithTimeout：注入统一 HTML 头（UA/identity），可被覆盖', async () => {
  let seen: any
  const fake = (async (_url: any, init: any) => {
    seen = init.headers
    return new Response('ok')
  }) as typeof fetch
  await fetchWithTimeout('https://example.com', 1000, {}, fake)
  assert.equal(seen['user-agent'], DESKTOP_UA)
  assert.equal(seen['accept-encoding'], 'identity')
  await fetchWithTimeout('https://example.com', 1000, { headers: { 'user-agent': 'Custom/1.0' } }, fake)
  assert.equal(seen['user-agent'], 'Custom/1.0')
})

// ---------- RateLimitError ----------

test('RateLimitError：类型化限流错误（name/provider/message）', () => {
  const e = new RateLimitError('Bing')
  assert.ok(e instanceof Error)
  assert.equal(e.name, 'RateLimitError')
  assert.equal(e.provider, 'Bing')
  assert.ok(e.message.includes('429'))
})

// ---------- constants 公共表 ----------

test('PAN_CRAWL_JUNK_URL：垃圾站命中 / 资源站不误伤', () => {
  assert.ok(PAN_CRAWL_JUNK_URL.test('https://www.gov.cn/xxx'))
  assert.ok(PAN_CRAWL_JUNK_URL.test('https://news.sina.com.cn/a'))
  assert.ok(PAN_CRAWL_JUNK_URL.test('https://www.bilibili.com/video'))
  assert.ok(PAN_CRAWL_JUNK_URL.test('https://baike.baidu.com/item'))  // bing 版并集新增
  assert.ok(!PAN_CRAWL_JUNK_URL.test('https://panhub.example.com/post/1'))
  assert.ok(!PAN_CRAWL_JUNK_URL.test('https://www.123pan.com/s/abc'))
})

test('PAN_CRAWL_PAN_HOST：网盘直链域名命中 / 普通页不命中', () => {
  assert.ok(PAN_CRAWL_PAN_HOST.test('https://pan.quark.cn/s/abc123'))
  assert.ok(PAN_CRAWL_PAN_HOST.test('https://www.alipan.com/s/xyz'))
  assert.ok(PAN_CRAWL_PAN_HOST.test('https://115.com/s/aaa'))
  assert.ok(!PAN_CRAWL_PAN_HOST.test('https://res.example.com/pan-list'))
})

test('PAN_CRAWL_PAN_HINT：网盘关键词命中（含并集新增"移动云"）', () => {
  assert.ok(PAN_CRAWL_PAN_HINT.test('某剧 4K 夸克网盘 全集'))
  assert.ok(PAN_CRAWL_PAN_HINT.test('移动云盘资源分享'))  // uapi 版并集新增
  assert.ok(PAN_CRAWL_PAN_HINT.test('quark download'))
  assert.ok(!PAN_CRAWL_PAN_HINT.test('学术论文写作指南'))
})
