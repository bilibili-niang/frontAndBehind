/** 网页工具类 W2：8 个复杂页。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'
const missed = []

const edit = (key, replacements) => {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')
  if (src.includes("t('tools.item.")) { console.log('skip (done)', key); return }
  if (!src.includes('useI18n')) {
    src = src.replace(/(import \{[^}]*\} from 'vue'\n)/, `$1import { useI18n } from 'vue-i18n'\n`)
  }
  if (!src.includes('const { t } = useI18n()')) {
    src = src.replace(/(setup\(\)\s*\{\n)/, `$1    const { t } = useI18n()\n`)
  }
  src = src.replace(/<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`)
  src = src.replace(/<ToolPageShell\n\s*title="[^"]*"\n\s*description="[^"]*"\n\s*>/g,
    `<ToolPageShell\n        title={t('tools.item.${key}.title')}\n        description={t('tools.item.${key}.desc')}\n      >`)
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('url-parser', [
  ["{ label: '协议'", "{ label: t('tools.ui.urlProtocol')"],
  ["{ label: '用户名'", "{ label: t('tools.ui.urlUsername')"],
  ["{ label: '密码'", "{ label: t('tools.ui.urlPassword')"],
  ["{ label: '主机名'", "{ label: t('tools.ui.urlHostname')"],
  ["{ label: '端口'", "{ label: t('tools.ui.urlPort')"],
  ["'(协议默认)'", "t('tools.ui.urlDefaultPort')"],
  ["{ label: '主机'", "{ label: t('tools.ui.urlHost')"],
  ["{ label: '来源'", "{ label: t('tools.ui.urlOrigin')"],
  ["{ label: '路径'", "{ label: t('tools.ui.urlPath')"],
  ["{ label: '查询串'", "{ label: t('tools.ui.urlQuery')"],
  ["{ label: '哈希'", "{ label: t('tools.ui.urlHash')"],
  ["rows.push({ label: `参数 ${key}`, value })", "rows.push({ label: t('tools.ui.urlParam', { key }), value })"],
  ["message: '不是合法的 URL'", "message: t('tools.ui.urlInvalid')"],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
])

edit('device-information', [
  ["{ label: '平台'", "{ label: t('tools.ui.devPlatform')"],
  ["{ label: '语言'", "{ label: t('tools.ui.devLanguage')"],
  ["{ label: '屏幕分辨率'", "{ label: t('tools.ui.devScreenResolution')"],
  ["{ label: '可用屏幕'", "{ label: t('tools.ui.devAvailableScreen')"],
  ["{ label: '色深'", "{ label: t('tools.ui.devColorDepth')"],
  ["{ label: '设备像素比'", "{ label: t('tools.ui.devPixelRatio')"],
  ["{ label: '视口'", "{ label: t('tools.ui.devViewport')"],
  ["{ label: 'CPU 逻辑核心'", "{ label: t('tools.ui.devCpuCores')"],
  ["{ label: '内存（近似）'", "{ label: t('tools.ui.devMemory')"],
  ["{ label: '时区'", "{ label: t('tools.ui.devTimezone')"],
  ["'ontouchstart' in window ? '支持' : '不支持'", "'ontouchstart' in window ? t('tools.ui.devTouchYes') : t('tools.ui.devTouchNo')"],
  ["{ label: '触控'", "{ label: t('tools.ui.devTouch')"],
  ["{ label: 'Cookie 启用'", "{ label: t('tools.ui.devCookie')"],
  ["nav.cookieEnabled ? '是' : '否'", "nav.cookieEnabled ? t('tools.ui.devYes') : t('tools.ui.devNo')"],
  ["{ label: '在线状态'", "{ label: t('tools.ui.devOnline')"],
  ["nav.onLine ? '在线' : '离线'", "nav.onLine ? t('tools.ui.devOnlineYes') : t('tools.ui.devOnlineNo')"],
  ["{ label: 'Do Not Track'", "{ label: t('tools.ui.devDnt')"],
  ["nav.doNotTrack === '1' ? '开启' : '关闭/未设置'", "nav.doNotTrack === '1' ? t('tools.ui.devDntOn') : t('tools.ui.devDntOff')"],
  ["'已复制全部设备信息'", "t('tools.ui.copiedDeviceInfo')"],
  ['\n          <button class="jwt-pane__copy" onClick={copyAll}>复制全部</button>', "\n          <button class=\"jwt-pane__copy\" onClick={copyAll}>{t('tools.ui.copyAll')}</button>"],
])

edit('og-meta-generator', [
  ['<span class="tool-plain__label">标题</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogTitle\')}</span>'],
  ['<span class="tool-plain__label">站点名</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogSiteName\')}</span>'],
  ['<span class="tool-plain__label">描述</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogDescription\')}</span>'],
  ['<span class="tool-plain__label">页面 URL</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogPageUrl\')}</span>'],
  ['<span class="tool-plain__label">分享图 URL（1200×630 推荐）</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogImageUrl\')}</span>'],
  ['<span class="tool-plain__label">类型</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogType\')}</span>'],
  ['同时生成 Twitter Card', "{t('tools.ui.ogTwitterCard')}"],
  ['<span class="tool-plain__label">卡片预览</span>', '<span class="tool-plain__label">{t(\'tools.ui.ogPreview\')}</span>'],
  ['alt="分享图预览"', "alt={t('tools.ui.ogImageAlt')}"],
  ["{title.value || '（无标题）'}", "{title.value || t('tools.ui.ogNoTitle')}"],
  ["{description.value || '（无描述）'}", "{description.value || t('tools.ui.ogNoDescription')}"],
  ["copyText(output.value, '已复制 meta 标签')", "copyText(output.value, t('tools.ui.copiedMeta'))"],
])

edit('otp-generator', [
  ["const DIGIT_OPTIONS = [\n  { label: '6 位', value: '6' },\n  { label: '8 位', value: '8' }\n]",
   "const DIGIT_OPTIONS = [\n  { labelKey: 'tools.ui.otpDigits6', value: '6' },\n  { labelKey: 'tools.ui.otpDigits8', value: '8' }\n]"],
  ["{ label: 'SHA-1（最常见）', value: 'SHA-1' }", "{ labelKey: 'tools.ui.otpSha1', value: 'SHA-1' }"],
  ['<span class="tool-plain__label">密钥（base32）</span>', '<span class="tool-plain__label">{t(\'tools.ui.otpSecret\')}</span>'],
  ['placeholder="如 JBSWY3DPEHPK3PXP"', "placeholder={t('tools.ui.otpSecretPlaceholder')}"],
  ['<span class="tool-plain__label">位数</span>', '<span class="tool-plain__label">{t(\'tools.ui.otpDigits\')}</span>'],
  ['<span class="tool-plain__label">算法</span>', '<span class="tool-plain__label">{t(\'tools.ui.otpAlgorithm\')}</span>'],
  ["copyText(code.value, '已复制动态码')", "copyText(code.value, t('tools.ui.copiedOtp'))"],
  ['{secondsRemaining.value}s 后刷新', "{t('tools.ui.otpRefreshIn', { seconds: secondsRemaining.value })}"],
  ['<Button onClick={() => copyText(code.value, \'已复制动态码\')}>复制动态码</Button>', '<Button onClick={() => copyText(code.value, t(\'tools.ui.copiedOtp\'))}>{t(\'tools.ui.otpCopyCode\')}</Button>'],
  ['<p class="tool-plain__label">输入密钥后自动生成</p>', '<p class="tool-plain__label">{t(\'tools.ui.otpHint\')}</p>'],
  ['    return () => (\n      <ToolPageShell', "    const withLabels = (opts: Array<{ labelKey: string; value: string }>) =>\n      opts.map((o) => ({ label: t(o.labelKey), value: o.value }))\n\n    return () => (\n      <ToolPageShell"],
  ['options={DIGIT_OPTIONS}', 'options={withLabels(DIGIT_OPTIONS)}'],
  ['options={ALGORITHM_OPTIONS}', 'options={withLabels(ALGORITHM_OPTIONS)}'],
])

edit('jwt-parser', [
  ["copyText(JSON.stringify(result.ok ? result.data.header : null), '已复制 Header')", "copyText(JSON.stringify(result.ok ? result.data.header : null), t('tools.ui.copiedHeader'))"],
  ["copyText(JSON.stringify(result.ok ? result.data.payload : null), '已复制 Payload')", "copyText(JSON.stringify(result.ok ? result.data.payload : null), t('tools.ui.copiedPayload'))"],
  ['<span class="tool-plain__label">Signature（未校验）</span>', '<span class="tool-plain__label">{t(\'tools.ui.jwtSignature\')}</span>'],
])

edit('keycode-info', [
  ['<span class="tool-plain__label">最近按下</span>', '<span class="tool-plain__label">{t(\'tools.ui.keycodeLast\')}</span>'],
  ["{ label: '修饰键'", "{ label: t('tools.ui.keycodeModifiers')"],
  [".filter(Boolean).join(' + ') || '无'", ".filter(Boolean).join(' + ') || t('tools.ui.keycodeNone')"],
  ['<span class="tool-plain__label">按键历史</span>', '<span class="tool-plain__label">{t(\'tools.ui.keycodeHistory\')}</span>'],
  ['<p class="tool-plain__label">按下键盘任意键开始查询…</p>', '<p class="tool-plain__label">{t(\'tools.ui.keycodeHint\')}</p>'],
])

edit('slugify-string', [
  ['<span class="tool-plain__label">待转换的字符串</span>', '<span class="tool-plain__label">{t(\'tools.ui.slugInput\')}</span>'],
  ['placeholder="例如：攒点工具 Time Calculator!"', "placeholder={t('tools.ui.slugPlaceholder')}"],
  ['<span class="tool-plain__label">Slug 结果</span>', '<span class="tool-plain__label">{t(\'tools.ui.slugResult\')}</span>'],
  ["copyText(slug.value, '已复制 Slug')", "copyText(slug.value, t('tools.ui.copiedSlug'))"],
])

edit('html-wysiwyg-editor', [
  ["exec('formatBlock', '<p>') }}>正文</Button>", "exec('formatBlock', '<p>') }}>{t('tools.ui.wysiwygParagraph')}</Button>"],
  ["exec('insertUnorderedList') }}>• 列表</Button>", "exec('insertUnorderedList') }}>{t('tools.ui.wysiwygBulletList')}</Button>"],
  ["exec('insertOrderedList') }}>1. 列表</Button>", "exec('insertOrderedList') }}>{t('tools.ui.wysiwygNumberedList')}</Button>"],
  ["exec('formatBlock', '<blockquote>') }}>引用</Button>", "exec('formatBlock', '<blockquote>') }}>{t('tools.ui.wysiwygQuote')}</Button>"],
  ['<Button size="small" onClick={applyLink}>插入链接</Button>', '<Button size="small" onClick={applyLink}>{t(\'tools.ui.wysiwygInsertLink\')}</Button>'],
  ['<Tag>execCommand 为浏览器原生 API（已进标准弃用轨道但全兼容）</Tag>', '<Tag>{t(\'tools.ui.wysiwygExecNote\')}</Tag>'],
  ["{mode.value === 'rich' ? '查看 HTML 源码' : '回到富文本'}", "{mode.value === 'rich' ? t('tools.ui.wysiwygViewHtml') : t('tools.ui.wysiwygViewRich')}"],
  ["copyText(html.value, '已复制 HTML')", "copyText(html.value, t('tools.ui.copiedHtml'))"],
  ['<Button type="primary" onClick={() => copyText(html.value, \'已复制 HTML\')}>复制 HTML</Button>', '<Button type="primary" onClick={() => copyText(html.value, t(\'tools.ui.copiedHtml\'))}>{t(\'tools.ui.wysiwygCopyHtml\')}</Button>'],
  ['<Button onClick={() => { html.value = \'\'; if (editorRef.value) editorRef.value.innerHTML = \'\' }}>清空</Button>', '<Button onClick={() => { html.value = \'\'; if (editorRef.value) editorRef.value.innerHTML = \'\' }}>{t(\'tools.ui.emailClear\')}</Button>'],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
