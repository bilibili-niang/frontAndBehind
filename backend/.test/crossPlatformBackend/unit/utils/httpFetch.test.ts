/**
 * httpFetch 单测（Wave2 mu / 方案 §5 矩阵 utils）
 *
 * 覆盖 src/utils/httpFetch.ts 的常量契约与纯函数（fetchImpl 注入，全程不触网）：
 * ① DESKTOP_UA / HTML_FETCH_HEADERS 常量契约（identity 编码防 undici 解压失败）；
 * ② RateLimitError：类型化 429（provider 标识 + detail 拼接 + name）；
 * ③ requestWithTimeout：fetchImpl 注入透传 + AbortController 超时触发（挂起的 fetch 收到 abort 信号）；
 * ④ fetchWithTimeout：默认 HTML 头合并 + init.headers 可覆盖 + redirect:follow 默认；
 * ⑤ detectCharset：Content-Type header 优先 → meta 标签回落 → 默认 utf-8；
 * ⑥ decodeBody：合法 charset 正常解码、非法 charset 回落 utf-8；
 * ⑦ extractHtmlTitle：提取 / 截 200 字符 / 压缩空白 / 无 title 返回空串。
 *
 * proxiesSigner 在 MetaProvider（svc 代理辖区），本文件不涉及。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/httpFetch.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  DESKTOP_UA,
  HTML_FETCH_HEADERS,
  RateLimitError,
  requestWithTimeout,
  fetchWithTimeout,
  detectCharset,
  decodeBody,
  extractHtmlTitle
} from '../../../../apps/crossPlatformBackend/src/utils/httpFetch'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：全部 fetch 均为注入的 stub，真实 fetch 误触立即炸出
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

const encoder = new TextEncoder()
const utf8Bytes = (s: string) => encoder.encode(s)

test('① DESKTOP_UA 与 HTML_FETCH_HEADERS 常量契约（identity 编码 + zh-CN 语言）', () => {
  assert.ok(DESKTOP_UA.startsWith('Mozilla/5.0'), '统一桌面 UA')
  assert.equal(HTML_FETCH_HEADERS['user-agent'], DESKTOP_UA, '默认头内 UA 与常量同源')
  assert.equal(HTML_FETCH_HEADERS['accept-encoding'], 'identity', 'identity 规避 undici 解压失败')
  assert.match(HTML_FETCH_HEADERS['accept-language'] as string, /^zh-CN/)
  assert.match(HTML_FETCH_HEADERS.accept as string, /text\/html/)
})

test('② RateLimitError：类型化 429——provider 标识、detail 拼接、错误名', () => {
  const withDetail = new RateLimitError('tmdb', 'quota exceeded')
  assert.equal(withDetail.name, 'RateLimitError')
  assert.equal(withDetail.provider, 'tmdb')
  assert.equal(withDetail.message, 'tmdb 接口限流(429)：quota exceeded')
  assert.ok(withDetail instanceof Error)

  const noDetail = new RateLimitError('bing')
  assert.equal(noDetail.message, 'bing 接口限流(429)')
})

test('③ requestWithTimeout：fetchImpl 注入透传 url/init/signal，超时触发 abort', async () => {
  // 3a. 参数透传
  let seenUrl = ''
  let seenInit: RequestInit | null = null
  const ok = async (url: string | URL, init?: RequestInit): Promise<Response> => {
    seenUrl = String(url)
    seenInit = init ?? null
    return { ok: true, status: 200 } as unknown as Response
  }
  const res = await requestWithTimeout('https://unit.test/api', { method: 'POST' }, 1000, ok as typeof fetch)
  assert.equal(res.status, 200)
  assert.equal(seenUrl, 'https://unit.test/api')
  assert.equal(seenInit?.method, 'POST')
  assert.ok(seenInit?.signal instanceof AbortSignal, '应注入 AbortController 的 signal')

  // 3b. 超时：挂起的 fetchImpl 应收到 abort 事件
  let aborted = false
  const hanging = async (_url: string | URL, init?: RequestInit): Promise<Response> => {
    await new Promise<void>((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true
        reject(new Error('AbortError'))
      })
      // 不 resolve —— 模拟挂起
    })
    return { ok: true } as unknown as Response
  }
  const start = Date.now()
  await assert.rejects(
    () => requestWithTimeout('https://unit.test/slow', {}, 50, hanging as typeof fetch),
    /AbortError/
  )
  assert.equal(aborted, true, '超时应触发 abort 事件')
  assert.ok(Date.now() - start < 1000, '超时应在 timeoutMs 附近发生而非挂死')
})

test('④ fetchWithTimeout：默认 HTML 头合并 + init.headers 覆盖 + redirect:follow 默认', async () => {
  let seenInit: RequestInit | null = null
  const spy = async (_url: string | URL, init?: RequestInit): Promise<Response> => {
    seenInit = init ?? null
    return { ok: true, status: 200 } as unknown as Response
  }
  await fetchWithTimeout('https://unit.test/page', 1000, { headers: { 'accept-language': 'en-US' } }, spy as typeof fetch)
  const headers = (seenInit?.headers ?? {}) as Record<string, string>
  assert.equal(headers['accept-language'], 'en-US', 'init.headers 应覆盖默认头')
  assert.equal(headers['user-agent'], DESKTOP_UA, '默认 UA 保留')
  assert.equal(headers['accept-encoding'], 'identity', '默认 identity 保留')
  assert.equal(seenInit?.redirect, 'follow', '默认跟随重定向')
})

test('⑤ detectCharset：header 优先 → meta 标签回落 → 默认 utf-8（统一小写）', () => {
  // header 优先（含大写规范化为小写）
  assert.equal(detectCharset('text/html; Charset=GBK', utf8Bytes('')), 'gbk')
  // header 缺失：meta 标签
  assert.equal(detectCharset(null, utf8Bytes('<html><head><meta charset="gb2312"></head>')), 'gb2312')
  assert.equal(detectCharset(null, utf8Bytes("<meta http-equiv='Content-Type' content='text/html; charset=UTF-8'>")), 'utf-8')
  // 都缺失：默认 utf-8
  assert.equal(detectCharset(null, utf8Bytes('<html>no charset here</html>')), 'utf-8')
  assert.equal(detectCharset('', utf8Bytes('')), 'utf-8')
})

test('⑥ decodeBody：合法 charset 正常解码；非法 charset 回落 utf-8 不炸', () => {
  assert.equal(decodeBody(utf8Bytes('你好，世界'), 'utf-8'), '你好，世界')
  assert.equal(decodeBody(utf8Bytes('plain ascii'), 'ascii'), 'plain ascii')
  assert.equal(decodeBody(utf8Bytes('fallback'), 'not-a-real-charset'), 'fallback', '非法 charset 应回落 utf-8')
})

test('⑦ extractHtmlTitle：提取 / 截 200 字符 / 压缩空白 / 无 title 空串', () => {
  assert.equal(extractHtmlTitle('<html><head><title>攒点工具</title></head></html>'), '攒点工具')
  assert.equal(extractHtmlTitle('<TITLE>大小写不敏感</TITLE>'), '大小写不敏感')
  assert.equal(extractHtmlTitle('<title>  空  格 \n 折叠 </title>'), '空 格 折叠', '连续空白压缩为单空格')
  // 超 200 字符：正则捕获组 [^<]{1,200} 后紧跟 </title>，超长内容整体不命中 → 现状返回空串
  // （产码注释声称"截 200 字符"与实际行为不符——缺陷已记录上报，测试锁定现状，产码修复后同步改为正向断言）
  const long = '字'.repeat(300)
  assert.equal(extractHtmlTitle(`<title>${long}</title>`), '', '超长 title 现状行为：整体不命中返回空串')
  // 上限内（200 字符恰在捕获上限）可正常提取
  assert.equal(extractHtmlTitle(`<title>${'字'.repeat(200)}</title>`).length, 200)
  assert.equal(extractHtmlTitle('<html><body>no title tag</body></html>'), '')
})
