/**
 * GitHub OAuth front 回跳白名单单测（2026-12-03）
 * 回归：frontendBase 曾指旧域 zandian，从 www 发起的 front=www 被拒 →
 * 回调甩到旧域导致登录报错。白名单改为多生产域后，两域都应放行。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveFrontOrigin,
  resolveCallbackUrl,
  resolveCallbackOrigin,
  isLocalOriginUrl,
  isValidFrontendBase,
  KNOWN_FRONT_ORIGINS,
} from '../../../../apps/crossPlatformBackend/src/controller/AuthGithub/frontOrigins'

const conf = (frontendBase: string) => ({ frontendBase })

test('① 已知生产域（www / zandian）均放行，与 frontendBase 取值无关', () => {
  assert.ok(KNOWN_FRONT_ORIGINS.has('https://www.fight4beauty.com'))
  assert.ok(KNOWN_FRONT_ORIGINS.has('https://zandian.fight4beauty.com'))
  // frontendBase 指任一域，另一生产域的 front 仍放行
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'https://zandian.fight4beauty.com'), 'https://zandian.fight4beauty.com/')
  assert.equal(resolveFrontOrigin(conf('https://zandian.fight4beauty.com'), 'https://www.fight4beauty.com'), 'https://www.fight4beauty.com/')
})

test('② 放行带 pathname 的发起页（绑定场景落回原地）', () => {
  assert.equal(
    resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'https://www.fight4beauty.com/pkg-admin/setting/profile'),
    'https://www.fight4beauty.com/pkg-admin/setting/profile'
  )
})

test('③ frontendBase 自定义同源放行；本地开发 localhost/127.0.0.1 放行', () => {
  assert.equal(resolveFrontOrigin(conf('https://custom.example.com'), 'https://custom.example.com'), 'https://custom.example.com/')
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'http://localhost:3300'), 'http://localhost:3300/')
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'http://127.0.0.1:5173'), 'http://127.0.0.1:5173/')
})

test('④ 任意外部 origin / 非法 URL / 缺参 → undefined（回落 frontendBase，防 open redirect）', () => {
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'https://evil.example.com'), undefined)
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'https://www.fight4beauty.com.evil.com'), undefined)
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), 'not a url'), undefined)
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), ''), undefined)
  assert.equal(resolveFrontOrigin(conf('https://www.fight4beauty.com'), undefined), undefined)
})

test('⑤ frontendBase 为空时仍放行已知生产域与本地，不抛错', () => {
  assert.equal(resolveFrontOrigin(conf(''), 'https://www.fight4beauty.com'), 'https://www.fight4beauty.com/')
  assert.equal(resolveFrontOrigin(conf(''), 'http://localhost:3300'), 'http://localhost:3300/')
})

test('⑥ 本地发起域生成同地回调；生产发起域生成对应生产回调', () => {
  assert.equal(
    resolveCallbackUrl(conf('https://www.fight4beauty.com'), 'https://www.fight4beauty.com'),
    'https://www.fight4beauty.com/api/auth/github/callback'
  )
  assert.equal(
    resolveCallbackUrl(conf('https://zandian.fight4beauty.com'), 'https://zandian.fight4beauty.com'),
    'https://zandian.fight4beauty.com/api/auth/github/callback'
  )
  assert.equal(
    resolveCallbackUrl(conf('https://www.fight4beauty.com'), 'http://localhost:3300'),
    'http://localhost:3300/api/auth/github/callback'
  )
  assert.equal(
    resolveCallbackUrl(conf('https://www.fight4beauty.com'), 'http://127.0.0.1:3300'),
    'http://127.0.0.1:3300/api/auth/github/callback'
  )
})

test('⑦ 非法配置回调域回落 play 直连域；本地域默认不作为生产回调兜底', () => {
  assert.equal(
    resolveCallbackUrl({ frontendBase: 'https://www.fight4beauty.com', callbackBase: 'https://evil.example.com' }),
    'https://play.fight4beauty.com/api/auth/github/callback'
  )
  assert.equal(resolveCallbackOrigin('http://localhost:3300'), undefined)
  assert.equal(resolveCallbackOrigin('http://localhost:3300', { allowLocal: true }), 'http://localhost:3300')
})

test('⑧ 本地地址识别只接受回环主机与 http/https 协议', () => {
  assert.equal(isLocalOriginUrl('http://localhost:3300'), true)
  assert.equal(isLocalOriginUrl('http://127.0.0.1:3300'), true)
  assert.equal(isLocalOriginUrl('https://localhost:3300'), true)
  assert.equal(isLocalOriginUrl('https://example.com'), false)
  assert.equal(isLocalOriginUrl('http://localhost.evil.com'), false)
  assert.equal(isLocalOriginUrl('ftp://localhost:3300'), false)
})

test('⑨ 前端基址校验：本地回环仅开发环境放行，生产要求合法域名', () => {
  assert.equal(isValidFrontendBase('https://www.fight4beauty.com'), true)
  assert.equal(isValidFrontendBase('http://localhost:3300'), false)
  assert.equal(isValidFrontendBase('http://localhost:3300', { allowLocal: true }), true)
  assert.equal(isValidFrontendBase('http://127.0.0.1:3300', { allowLocal: true }), true)
  assert.equal(isValidFrontendBase('http://internal:3000'), false)
  assert.equal(isValidFrontendBase('ftp://localhost:3300'), false)
  assert.equal(isValidFrontendBase('not-a-url'), false)
})
