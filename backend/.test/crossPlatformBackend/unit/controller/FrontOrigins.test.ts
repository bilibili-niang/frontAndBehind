/**
 * GitHub OAuth 回跳/回调地址白名单单测（2026-12-03 建，2026-12-17 扩回调域）
 * 回归①：frontendBase 曾指旧域 zandian，从 www 发起的 front=www 被拒 → 回调甩到旧域报错。
 * 回归②：authorize 不传 redirect_uri → GitHub 用 App 登记的旧 api 域回调（502）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveFrontOrigin,
  KNOWN_FRONT_ORIGINS,
  KNOWN_CALLBACK_ORIGINS,
  GITHUB_CALLBACK_PATH,
  DEFAULT_CALLBACK_BASE,
  resolveCallbackBase,
  buildRedirectUri,
  buildAuthorizeUrl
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

test('⑥ 回调域白名单含 www/zandian/play，不含已废弃 api 域', () => {
  assert.ok(KNOWN_CALLBACK_ORIGINS.has('https://www.fight4beauty.com'))
  assert.ok(KNOWN_CALLBACK_ORIGINS.has('https://zandian.fight4beauty.com'))
  assert.ok(KNOWN_CALLBACK_ORIGINS.has('https://play.fight4beauty.com'))
  assert.ok(!KNOWN_CALLBACK_ORIGINS.has('https://api.fight4beauty.com'))
  assert.equal(GITHUB_CALLBACK_PATH, '/api/auth/github/callback')
})

test('⑦ buildAuthorizeUrl 显式带 redirect_uri，优先级：front > callbackBase > play 兜底', () => {
  const parse = (url: string) => new URL(url)
  const redirect = (url: string) => parse(url).searchParams.get('redirect_uri')

  // front 为白名单内发起域（带 pathname 也只取 origin）→ 用 front 域回调
  assert.equal(
    redirect(buildAuthorizeUrl({ clientId: 'cid', state: 'st', front: 'https://www.fight4beauty.com/pkg-admin/setting/profile' })),
    `https://www.fight4beauty.com${GITHUB_CALLBACK_PATH}`
  )
  // front 为本地开发（不在白名单）→ 回落 callbackBase
  assert.equal(
    redirect(buildAuthorizeUrl({ clientId: 'cid', state: 'st', front: 'http://localhost:3300', callbackBase: 'https://zandian.fight4beauty.com' })),
    `https://zandian.fight4beauty.com${GITHUB_CALLBACK_PATH}`
  )
  // front / callbackBase 均无有效值 → play 兜底
  assert.equal(
    redirect(buildAuthorizeUrl({ clientId: 'cid', state: 'st' })),
    `${DEFAULT_CALLBACK_BASE}${GITHUB_CALLBACK_PATH}`
  )
  // 非法 callbackBase（旧 api / 外部域）→ 不采信，回落 play
  assert.equal(
    redirect(buildAuthorizeUrl({ clientId: 'cid', state: 'st', callbackBase: 'https://api.fight4beauty.com' })),
    `${DEFAULT_CALLBACK_BASE}${GITHUB_CALLBACK_PATH}`
  )
  // client_id / state / scope 齐全
  const u = parse(buildAuthorizeUrl({ clientId: 'cid', state: 'st' }))
  assert.equal(u.hostname, 'github.com')
  assert.equal(u.searchParams.get('client_id'), 'cid')
  assert.equal(u.searchParams.get('state'), 'st')
  assert.equal(u.searchParams.get('scope'), 'read:user')
})

test('⑧ resolveCallbackBase 只放行白名单域，规范化为 origin', () => {
  assert.equal(resolveCallbackBase('https://play.fight4beauty.com'), 'https://play.fight4beauty.com')
  assert.equal(resolveCallbackBase('https://www.fight4beauty.com/'), 'https://www.fight4beauty.com')
  assert.equal(resolveCallbackBase('https://www.fight4beauty.com/any/path'), 'https://www.fight4beauty.com')
  assert.equal(resolveCallbackBase('https://api.fight4beauty.com'), undefined)
  assert.equal(resolveCallbackBase('https://evil.example.com'), undefined)
  assert.equal(resolveCallbackBase('not a url'), undefined)
  assert.equal(resolveCallbackBase(undefined), undefined)
})

test('⑨ buildRedirectUri 拼接 origin + 回调路径，去除尾斜杠', () => {
  assert.equal(buildRedirectUri('https://play.fight4beauty.com'), 'https://play.fight4beauty.com/api/auth/github/callback')
  assert.equal(buildRedirectUri('https://www.fight4beauty.com/'), 'https://www.fight4beauty.com/api/auth/github/callback')
})
