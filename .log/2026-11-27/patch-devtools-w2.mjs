/** 开发工具类 W2：5 个复杂页（csv-tools/chmod/email/regex-tester/regex-memo）。 */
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

edit('csv-tools', [
  ['<TabPane key="preview" tab="预览与转换">', '<TabPane key="preview" tab={t(\'tools.ui.csvPreview\')}>'],
  ['<TabPane key="encoding" tab="编码转换">', '<TabPane key="encoding" tab={t(\'tools.ui.csvEncoding\')}>'],
  ['<TabPane key="split" tab="按行分割">', '<TabPane key="split" tab={t(\'tools.ui.csvSplit\')}>'],
  ['<span class="tool-plain__label">CSV 文本（首行为表头）</span>', '<span class="tool-plain__label">{t(\'tools.ui.csvCsvText\')}</span>'],
  ['<span class="tool-plain__label">预览（{result.rows.length} 行）</span>', '<span class="tool-plain__label">{t(\'tools.ui.csvPreviewRows\', { count: result.rows.length })}</span>'],
  ["copyText(jsonOutput.value, '已复制 JSON')", "copyText(jsonOutput.value, t('tools.ui.copiedJson'))"],
  ['复制为 JSON', "{t('tools.ui.csvCopyJson')}"],
  ["copyText(mdOutput.value, '已复制 Markdown')", "copyText(mdOutput.value, t('tools.ui.copiedMarkdown'))"],
  ['复制为 Markdown', "{t('tools.ui.csvCopyMarkdown')}"],
  ['选中 GBK/GB18030/Big5 文件转为 UTF-8（浏览器限制：仅支持非 UTF-8 源 → UTF-8 目标）。', "{t('tools.ui.csvEncodingNote')}"],
  ['<span class="tool-plain__label">文件编码</span>', '<span class="tool-plain__label">{t(\'tools.ui.csvFileEncoding\')}</span>'],
  ['<span class="tool-plain__label">转换结果（UTF-8）</span>', '<span class="tool-plain__label">{t(\'tools.ui.csvConvertResult\')}</span>'],
  ['下载 UTF-8 文件', "{t('tools.ui.csvDownloadUtf8')}"],
  ['<span class="tool-plain__label">每块行数</span>', '<span class="tool-plain__label">{t(\'tools.ui.csvChunkLines\')}</span>'],
  ["<span class=\"tool-plain__label\">共 {chunks.value.length} 块（内容取「预览与转换」Tab 的输入）</span>",
   "<span class=\"tool-plain__label\">{t('tools.ui.csvChunkSummary', { count: chunks.value.length })}</span>"],
  ["<span class=\"csv-pane__chunk-label\">第 {i + 1} 块（{chunk.split('\\n').length} 行）</span>",
   "<span class=\"csv-pane__chunk-label\">{t('tools.ui.csvChunkLabel', { i: i + 1, lines: chunk.split('\\n').length })}</span>"],
  ["copyText(chunk, `已复制第 ${i + 1} 块`)", "copyText(chunk, t('tools.ui.copiedChunk', { i: i + 1 }))"],
  ['\n                            复制\n', "\n                            {t('tools.ui.copyShort')}\n"],
  ['\n                            下载\n', "\n                            {t('tools.ui.csvDownload')}\n"],
  ['<p class="tool-plain__label">请先在「预览与转换」粘贴内容</p>', '<p class="tool-plain__label">{t(\'tools.ui.csvHint\')}</p>'],
  ['convertError.value = `浏览器不支持该编码：${(e as Error).message}`', "convertError.value = t('tools.ui.csvUnsupportedEncoding', { message: (e as Error).message })"],
  ["() => (convertError.value = '文件读取失败')", "() => (convertError.value = t('tools.ui.csvReadFailed'))"],
])

edit('chmod-calculator', [
  ["const WHO: { key: 'owner' | 'group' | 'other'; label: string }[] = [\n  { key: 'owner', label: '所有者 (owner)' },\n  { key: 'group', label: '组 (group)' },\n  { key: 'other', label: '其他 (other)' }\n]",
   "const WHO: { key: 'owner' | 'group' | 'other'; labelKey: string }[] = [\n  { key: 'owner', labelKey: 'tools.ui.chmodOwner' },\n  { key: 'group', labelKey: 'tools.ui.chmodGroup' },\n  { key: 'other', labelKey: 'tools.ui.chmodOther' }\n]"],
  ['copyText(octal.value, \'已复制权限数字\')', "copyText(octal.value, t('tools.ui.copiedPermission'))"],
  ['<span class="unit-pane__row-name">权限数字</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.chmodPermissionNumber\')}</span>'],
  ['copyText(symbolic.value, \'已复制符号模式\')', "copyText(symbolic.value, t('tools.ui.copiedSymbolic'))"],
  ['<span class="unit-pane__row-name">符号模式</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.chmodSymbolic\')}</span>'],
  ['<span class="tool-plain__label">目标路径</span>', '<span class="tool-plain__label">{t(\'tools.ui.chmodTargetPath\')}</span>'],
  ['<span class="tool-plain__label">命令</span>', '<span class="tool-plain__label">{t(\'tools.ui.chmodCommand\')}</span>'],
  ["copyText(command.value, '已复制命令')", "copyText(command.value, t('tools.ui.copiedCommand'))"],
  ['复制命令', "{t('tools.ui.chmodCopyCommand')}"],
  ['<span class="tool-plain__label">{who.label}</span>', '<span class="tool-plain__label">{t(who.labelKey)}</span>'],
])

edit('email-normalizer', [
  ['<span class="tool-plain__label">输入（支持换行/逗号/分号分隔）</span>', '<span class="tool-plain__label">{t(\'tools.ui.emailInput\')}</span>'],
  ['\n              转小写\n', "\n              {t('tools.ui.emailLowercase')}\n"],
  ['\n              去重\n', "\n              {t('tools.ui.listDedupe')}\n"],
  ['\n              排序\n', "\n              {t('tools.ui.listSort')}\n"],
  ['<Tag color="green">有效 {result.value.emails.length}</Tag>', '<Tag color="green">{t(\'tools.ui.emailValid\', { count: result.value.emails.length })}</Tag>'],
  ['<Tag color="red">无效 {result.value.invalid.length}</Tag>', '<Tag color="red">{t(\'tools.ui.emailInvalid\', { count: result.value.invalid.length })}</Tag>'],
  ["copyText(joined.value, '已复制全部邮箱')", "copyText(joined.value, t('tools.ui.copiedAllEmails'))"],
  ['\n                复制\n', "\n                {t('tools.ui.copyShort')}\n"],
  ['<Button onClick={() => (input.value = \'\')}>清空</Button>', '<Button onClick={() => (input.value = \'\')}>{t(\'tools.ui.emailClear\')}</Button>'],
  ['<span class="tool-plain__label">无效项（未通过格式校验）</span>', '<span class="tool-plain__label">{t(\'tools.ui.emailInvalidItems\')}</span>'],
])

edit('regex-tester', [
  ["const FLAGS: FlagDef[] = [\n  { key: 'g', label: 'g 全局' },\n  { key: 'i', label: 'i 忽略大小写' },\n  { key: 'm', label: 'm 多行' },\n  { key: 's', label: 's 单行（. 匹配换行）' },\n  { key: 'u', label: 'tools.ui.regexFlagU' },\n  { key: 'v', label: 'v Unicode 集' }\n]",
   "const FLAGS: FlagDef[] = [\n  { key: 'g', label: 'tools.ui.regexFlagG' },\n  { key: 'i', label: 'tools.ui.regexFlagI' },\n  { key: 'm', label: 'tools.ui.regexFlagM' },\n  { key: 's', label: 'tools.ui.regexFlagS' },\n  { key: 'u', label: 'tools.ui.regexFlagU' },\n  { key: 'v', label: 'tools.ui.regexFlagV' }\n]"],
  ['<span class="tool-plain__label">正则表达式</span>', '<span class="tool-plain__label">{t(\'tools.ui.regexExpression\')}</span>'],
  ['placeholder="如 \\d+"', "placeholder={t('tools.ui.regexPlaceholder')}"],
  ['<span class="tool-plain__label">测试文本</span>', '<span class="tool-plain__label">{t(\'tools.ui.regexTestText\')}</span>'],
  ['<span class="tool-plain__label">高亮预览（{matches.value.length} 处匹配）</span>', '<span class="tool-plain__label">{t(\'tools.ui.regexHighlight\', { count: matches.value.length })}</span>'],
  ['<span class="tool-plain__label">匹配列表</span>', '<span class="tool-plain__label">{t(\'tools.ui.regexMatchList\')}</span>'],
  ["{m.text || '(空匹配)'}", "{m.text || t('tools.ui.regexEmptyMatch')}"],
  ["`  组：${m.groups.map((g) => g ?? '—').join(' / ')}`", "`  ${t('tools.ui.regexGroups', { groups: m.groups.map((g) => g ?? '—').join(' / ') })}`"],
  ['{flag.label}', "{t(flag.label)}"],
])

edit('regex-memo', [
  ['note="点击条目复制；配合「正则表达式测试」工具实时验证。"', "note={t('tools.ui.regexMemoNote')}"],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
