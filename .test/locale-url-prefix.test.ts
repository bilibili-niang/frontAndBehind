import assert from 'node:assert/strict'
import test from 'node:test'
import { localeFromPath, withLocalePrefix } from '../frontApps/apps/admin/src/locales/localeUrl'

// 语言前缀解析必须同时兼容两种入参：
// 1) vue-router 的 route.path（不含 Vite base，生产根路径部署）
// 2) window.location.pathname（含 Vite base，如本地 dev 的 /pkg-admin/）
test('localeFromPath 识别不带 base 的路由路径', () => {
  assert.equal(localeFromPath('/en/share/home'), 'en-US')
  assert.equal(localeFromPath('/ja/share/home'), 'ja-JP')
  assert.equal(localeFromPath('/share/home'), null)
})

test('localeFromPath 识别带 Vite base 的浏览器路径', () => {
  const base = '/pkg-admin/'
  assert.equal(localeFromPath('/pkg-admin/en/share/home', base), 'en-US')
  assert.equal(localeFromPath('/pkg-admin/ja/share/home', base), 'ja-JP')
  assert.equal(localeFromPath('/pkg-admin/share/home', base), null)
  assert.equal(localeFromPath('/pkg-admin', base), null)
  // 生产根路径部署：base 为 '/'，等价于不传
  assert.equal(localeFromPath('/en/share/home', '/'), 'en-US')
})

test('withLocalePrefix 仍输出不含 base 的规范路径', () => {
  assert.equal(withLocalePrefix('/share/home', 'en-US'), '/en/share/home')
  assert.equal(withLocalePrefix('/en/share/home', 'zh-CN'), '/share/home')
})
