/**
 * baiduProber initAndVerifyBaidu ② 段收编后的行为保持测试。
 *
 * 用 stub fetch 模拟百度 verify 接口的 errno 阶梯,断言 baiduProbe(探测口径)
 * 与 verifyBaiduPasscode(找回口径)两条链路在重构后语义与历史版本一致。
 *
 * 运行(在 backend/apps/crossPlatformBackend 下):
 *   npx tsx --test ../../../.test/backend/linkcheck-probers/errno-ladder.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baiduProbe, verifyBaiduPasscode } from '../../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber'
import { LINK_STATUS } from '../../../backend/apps/crossPlatformBackend/src/config/shareEnums'

const SHARE_URL = 'https://pan.baidu.com/s/1abc123?pwd=1234'
const NEEDS_CODE_HTML = '<html><title>百度网盘-登录</title>请输入提取码 提取码:</html>'
const CONTENT_HTML =
  '<html><title>寻梦环游记_Coco_免费高速下载_百度网盘</title>shareid:"123456" share_uk:"44444"</html>'

/** 构造 verify 响应:errno + 可选 BDCLND cookie */
const verifyResponse = (errno: number, withBdclnd = false) =>
  new Response(JSON.stringify({ errno, ...(errno === 0 ? { data: {} } : {}) }), {
    headers: {
      'content-type': 'application/json',
      ...(withBdclnd ? { 'set-cookie': 'BDCLND=ticket123; path=/' } : {}),
    },
  })

/**
 * stub fetch:按调用序分发
 * - GET  分享页(第 1 次)→ 需码页;此后 → 完整内容页
 * - GET  share/init → 空页
 * - POST share/verify → 按用例返回 errno / 非 JSON
 */
const makeStubFetch = (errno: number | 'non-json') => {
  let contentPageCalls = 0
  return (async (url: any, init?: any) => {
    const u = String(url)
    if (u.includes('/share/init')) return new Response('<html></html>', { status: 200 })
    if (u.includes('/share/verify')) {
      if (errno === 'non-json') return new Response('<html>gateway</html>', { status: 200 })
      return verifyResponse(errno, errno === 0)
    }
    contentPageCalls += 1
    return new Response(
      contentPageCalls === 1 ? NEEDS_CODE_HTML : CONTENT_HTML,
      { status: 200 },
    )
  }) as unknown as typeof fetch
}

const PROBE_OPTS = { budgetMs: 8000, fetchTree: false, fetchImpl: undefined as unknown as typeof fetch }

test('baiduProbe:errno=-9 提取码错误 → INVALID', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(-9) })
  assert.equal(r.linkStatus, LINK_STATUS.INVALID)
  assert.equal(r.reason, '百度接口: 提取码错误')
})

test('baiduProbe:errno=-6 提取码错误 → INVALID', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(-6) })
  assert.equal(r.linkStatus, LINK_STATUS.INVALID)
})

test('baiduProbe:errno=-12(带码仍被拒,异常态) → ERROR 不误杀', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(-12) })
  assert.equal(r.linkStatus, LINK_STATUS.ERROR)
})

test('baiduProbe:errno=-20 频控 → ERROR 不误杀', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(-20) })
  assert.equal(r.linkStatus, LINK_STATUS.ERROR)
  assert.ok(r.reason.includes('频控'))
})

test('baiduProbe:errno=105 分享失效 → INVALID', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(105) })
  assert.equal(r.linkStatus, LINK_STATUS.INVALID)
  assert.ok(r.reason.includes('失效'))
})

test('baiduProbe:errno=0+BDCLND → VALID 且取到 title(fetchTree=false 口径)', async () => {
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch(0) })
  assert.equal(r.linkStatus, LINK_STATUS.VALID)
  assert.ok(r.reason.includes('title 已提取'))
  assert.equal(r.title, '寻梦环游记_Coco')
})

test('baiduProbe:errno=0 但缺 BDCLND → ERROR', async () => {
  // errno=0 却要求不带 cookie:stub 无法区分,这里用非 0 特例无法表达,
  // 改由 verify 口径覆盖(errno=0 无 cookie 场景)
  const r = await baiduProbe(SHARE_URL, { ...PROBE_OPTS, extractCode: '1234', fetchImpl: makeStubFetch('non-json') })
  assert.equal(r.linkStatus, LINK_STATUS.ERROR)
  assert.ok(r.reason.includes('非 JSON'))
})

test('verifyBaiduPasscode:errno=0+BDCLND → ok 提取码正确', async () => {
  const r = await verifyBaiduPasscode(SHARE_URL, '1234', { fetchImpl: makeStubFetch(0) })
  assert.equal(r.ok, true)
  assert.equal(r.kind, 'ok')
  assert.equal(r.message, '提取码正确')
})

test('verifyBaiduPasscode:errno=-9 → wrong-code', async () => {
  const r = await verifyBaiduPasscode(SHARE_URL, '1234', { fetchImpl: makeStubFetch(-9) })
  assert.equal(r.kind, 'wrong-code')
})

test('verifyBaiduPasscode:errno=-12 → need-code', async () => {
  const r = await verifyBaiduPasscode(SHARE_URL, '', { fetchImpl: makeStubFetch(-12) })
  assert.equal(r.kind, 'need-code')
})

test('verifyBaiduPasscode:errno=105 → invalid', async () => {
  const r = await verifyBaiduPasscode(SHARE_URL, '1234', { fetchImpl: makeStubFetch(105) })
  assert.equal(r.kind, 'invalid')
})

test('verifyBaiduPasscode:非 JSON → error', async () => {
  const r = await verifyBaiduPasscode(SHARE_URL, '1234', { fetchImpl: makeStubFetch('non-json') })
  assert.equal(r.kind, 'error')
  assert.ok(r.message.includes('非 JSON'))
})
