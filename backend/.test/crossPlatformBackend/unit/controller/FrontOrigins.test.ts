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
  KNOWN_FRONT_ORIGINS
} from '../../../../apps/crossPlatformBackend/src/controller/AuthGithub/frontOrigins'

const conf = (frontendBase: string) => ({ frontendBase })

test('① 已知生产域（www / zandian）均放行，与 frontendBase 取值无关', () => {
  assert.ok(KNOWN_FRONT_ORIGINS.has('https://www.fight4beauty.com'))
  assert.ok(KNOWN_FRONT_ORIGINS.has('https://zandian.fight4beauty.com'))
  // frontendBase 指任一域，另一生产域的 front 仍放行（回归核心场景）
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

test('⑥ 回调地址优先复用白名单前端域，本地/未知来源回落 play 直连域', () => {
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
    'https://play.fight4beauty.com/api/auth/github/callback'
  )
  assert.equal(
    resolveCallbackUrl({ frontendBase: 'https://www.fight4beauty.com', callbackBase: 'https://evil.example.com' }),
    'https://play.fight4beauty.com/api/auth/github/callback'
  )
})
