/** P5 验证：语言前缀 URL 工具与 core 白名单剥前缀口径。 */
import { localeFromPath, stripLocalePrefix, withLocalePrefix, localeAlternates, OG_LOCALE } from '../../frontApps/apps/admin/src/locales/localeUrl'

const checks: Array<[string, boolean]> = [
  ['detect /en/landing', localeFromPath('/en/landing') === 'en-US'],
  ['detect /ja/s/abc', localeFromPath('/ja/s/abc') === 'ja-JP'],
  ['detect /landing', localeFromPath('/landing') === null],
  ['detect /english/xxx 不误判', localeFromPath('/english/xxx') === null],
  ['strip /en/landing', stripLocalePrefix('/en/landing') === '/landing'],
  ['strip /ja/s/abc', stripLocalePrefix('/ja/s/abc') === '/s/abc'],
  ['strip / 保持', stripLocalePrefix('/') === '/'],
  ['zh 加前缀仍无前缀', withLocalePrefix('/landing', 'zh-CN') === '/landing'],
  ['en 加前缀', withLocalePrefix('/landing', 'en-US') === '/en/landing'],
  ['ja 根路径', withLocalePrefix('/', 'ja-JP') === '/ja'],
  ['重复前缀先剥再加', withLocalePrefix('/en/landing', 'ja-JP') === '/ja/landing'],
  ['og:locale 映射', OG_LOCALE['ja-JP'] === 'ja_JP']
]
// core 白名单剥前缀（与 packages/core/src/router/index.ts isPublicPath 同口径）
const isPublic = (p: string): boolean => {
  const normalized = p.replace(/^\/(en|ja)(?=\/|$)/, '') || '/'
  return ['/landing', '/s'].some((x) => x === normalized || normalized.startsWith(x + '/'))
}
checks.push(['core 白名单 /en/s/abc', isPublic('/en/s/abc')])
checks.push(['core 白名单 /ja/landing', isPublic('/ja/landing')])
checks.push(['core 不误放 /en/admin', !isPublic('/en/admin')])

for (const [name, ok] of checks) console.log(ok ? 'PASS' : 'FAIL', name)
if (checks.some(([, ok]) => !ok)) process.exit(1)
console.log('\nalternates 样例（基于当前 origin）:', JSON.stringify(localeAlternates('/landing')))
