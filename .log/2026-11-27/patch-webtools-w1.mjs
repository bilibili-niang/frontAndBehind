/** 网页工具类 W1：8 个简单页。 */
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
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('url-encoder', [
  ['<Radio.Button value="encode">编码</Radio.Button>', '<Radio.Button value="encode">{t(\'tools.ui.urlEncode\')}</Radio.Button>'],
  ['<Radio.Button value="decode">解码</Radio.Button>', '<Radio.Button value="decode">{t(\'tools.ui.urlDecode\')}</Radio.Button>'],
  ["direction.value === 'encode' ? '在此输入要编码的文本…' : '在此粘贴已编码的 URL…'",
   "direction.value === 'encode' ? t('tools.ui.urlHintEncode') : t('tools.ui.urlHintDecode')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])

edit('html-entities', [
  ['<Radio.Button value="escape">转义</Radio.Button>', '<Radio.Button value="escape">{t(\'tools.ui.htmlEscape\')}</Radio.Button>'],
  ['<Radio.Button value="unescape">反转义</Radio.Button>', '<Radio.Button value="unescape">{t(\'tools.ui.htmlUnescape\')}</Radio.Button>'],
  [`direction.value === 'escape' ? '<div class="a">文本</div>…' : '&lt;div&gt;&amp;nbsp;…'`,
   "direction.value === 'escape' ? t('tools.ui.htmlHintEscape') : t('tools.ui.htmlHintUnescape')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])

edit('basic-auth-generator', [
  ['<span class="tool-plain__label">用户名</span>', "<span class=\"tool-plain__label\">{t('tools.ui.basicUsername')}</span>"],
  ['<span class="tool-plain__label">密码</span>', "<span class=\"tool-plain__label\">{t('tools.ui.basicPassword')}</span>"],
  ['<span class="tool-plain__label">Authorization 头</span>', '<span class="tool-plain__label">{t(\'tools.ui.basicAuthHeader\')}</span>'],
  ["copyText(header.value, '已复制请求头')", "copyText(header.value, t('tools.ui.copiedHeader'))"],
  ['复制请求头', "{t('tools.ui.basicCopyHeader')}"],
])

edit('mime-types', [
  ['note="点击条目复制 MIME 值；下载场景配 Content-Disposition: attachment。"', "note={t('tools.ui.mimeNote')}"],
])

edit('http-status-codes', [
  ['note="401 是「没登录」，403 是「登录了但没权限」——别混用。"', "note={t('tools.ui.httpNote')}"],
])

edit('json-diff', [
  ["const KIND_TAG: Record<string, { color: string; text: string }> = {\n  added: { color: 'green', text: '新增' },\n  removed: { color: 'red', text: '删除' },\n  changed: { color: 'orange', text: '变更' }\n}",
   "const KIND_TAG: Record<string, { color: string; textKey: string }> = {\n  added: { color: 'green', textKey: 'tools.ui.jsonDiffAdded' },\n  removed: { color: 'red', textKey: 'tools.ui.jsonDiffRemoved' },\n  changed: { color: 'orange', textKey: 'tools.ui.jsonDiffChanged' }\n}"],
  ['error.value = `JSON 解析失败：${(e as Error).message}`', "error.value = t('tools.ui.jsonParseFailed', { message: (e as Error).message })"],
  ['<span class="tool-plain__label">左（基准）</span>', '<span class="tool-plain__label">{t(\'tools.ui.jsonDiffLeft\')}</span>'],
  ['<span class="tool-plain__label">右（对比）</span>', '<span class="tool-plain__label">{t(\'tools.ui.jsonDiffRight\')}</span>'],
  ['<p class="tool-plain__label">两份 JSON 完全一致</p>', '<p class="tool-plain__label">{t(\'tools.ui.jsonIdentical\')}</p>'],
  ['{KIND_TAG[row.kind].text}', "{t(KIND_TAG[row.kind].textKey)}"],
])

edit('safelink-decoder', [
  ['<span class="tool-plain__label">跳转链接</span>', '<span class="tool-plain__label">{t(\'tools.ui.safeLinkInput\')}</span>'],
  ['<span class="tool-plain__label">真实 URL</span>', '<span class="tool-plain__label">{t(\'tools.ui.safeLinkOutput\')}</span>'],
  ["copyText(output.value, '已复制真实链接')", "copyText(output.value, t('tools.ui.copiedRealUrl'))"],
  ['\n              复制\n', "\n              {t('tools.ui.copyShort')}\n"],
  ['<p class="tool-plain__label">识别 url= 查询参数并逐层解码；非跳转链接原样返回。</p>', '<p class="tool-plain__label">{t(\'tools.ui.safeLinkNote\')}</p>'],
])

edit('user-agent-parser', [
  ["{ label: '浏览器'", "{ label: t('tools.ui.uaBrowser')"],
  ["{ label: '渲染引擎'", "{ label: t('tools.ui.uaEngine')"],
  ["{ label: '操作系统'", "{ label: t('tools.ui.uaOS')"],
  ["{ label: '设备类型'", "{ label: t('tools.ui.uaDeviceType')"],
  ["{ label: '设备型号'", "{ label: t('tools.ui.uaDeviceModel')"],
  ['<Button onClick={() => (ua.value = navigator.userAgent)}>当前浏览器</Button>', '<Button onClick={() => (ua.value = navigator.userAgent)}>{t(\'tools.ui.uaCurrent\')}</Button>'],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
