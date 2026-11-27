/** 复杂转换页：color / case / amount-to-words / list-converter */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'

const edit = (key, replacements) => {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')
  if (!src.includes('useI18n')) {
    src = src.replace(/(import \{[^}]*\} from 'vue'\n)/, `$1import { useI18n } from 'vue-i18n'\n`)
  }
  if (!src.includes('const { t } = useI18n()')) {
    src = src.replace(/(setup\(\)\s*\{\n)/, `$1    const { t } = useI18n()\n`)
  }
  src = src.replace(
    /<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`
  )
  for (const [from, to] of replacements) {
    if (!src.includes(from)) throw new Error(`${key}: 未找到锚点 ${from}`)
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('color-converter', [
  ['<span class="tool-plain__label">颜色文本（HEX / rgb() / hsl()）</span>', '<span class="tool-plain__label">{t(\'tools.ui.colorTextLabel\')}</span>'],
  ['placeholder="如 #4f6ef7 / rgb(79, 110, 247) / hsl(225, 92%, 64%)"', 'placeholder={t(\'tools.ui.colorPlaceholder\')}'],
  ['copyText(row.value, `已复制 ${row.label}`)', 'copyText(row.value, t(\'tools.ui.copiedUnit\', { name: row.label }))'],
])

edit('case-converter', [
  ['<span class="tool-plain__label">输入</span>', '<span class="tool-plain__label">{t(\'tools.ui.inputLabel\')}</span>'],
  ['placeholder="如 hello world / helloWorld / hello_world"', 'placeholder={t(\'tools.ui.caseInputPlaceholder\')}'],
  ['<span class="tool-plain__label">单选模式</span>', '<span class="tool-plain__label">{t(\'tools.ui.caseSingleMode\')}</span>'],
  ["copyText(single.value, '已复制结果')", "copyText(single.value, t('tools.ui.copiedResult'))"],
  ['复制所选结果', "{t('tools.ui.caseCopySelected')}"],
  ['<span class="tool-plain__label">全部格式（点击复制）</span>', '<span class="tool-plain__label">{t(\'tools.ui.caseAllFormats\')}</span>'],
  ['copyText(row.value, `已复制 ${row.label}`)', 'copyText(row.value, t(\'tools.ui.copiedUnit\', { name: row.label }))'],
])

edit('amount-to-words', [
  ['<span class="tool-plain__label">金额（元，支持逗号分隔）</span>', '<span class="tool-plain__label">{t(\'tools.ui.amountLabel\')}</span>'],
  ['placeholder="如 12345.67"', 'placeholder={t(\'tools.ui.amountPlaceholder\')}'],
  ['<span class="tool-plain__label">大写金额</span>', '<span class="tool-plain__label">{t(\'tools.ui.amountUpper\')}</span>'],
  ["copyText(result.value.ok ? result.value.text : '', '已复制大写金额')", "copyText(result.value.ok ? result.value.text : '', t('tools.ui.amountCopied'))"],
  ["<p class=\"tool-plain__label\">规则：按《支付结算办法》——零的补省、角后无分补「整」、金额到分。</p>", "<p class=\"tool-plain__label\">{t('tools.ui.amountRule')}</p>"],
])

edit('list-converter', [
  // 模块级选项常量 → i18n key 表（setup 内 computed 读 t）
  [`const SORT_OPTIONS = [
  { label: '不排序', value: 'none' },
  { label: '字典升序', value: 'asc' },
  { label: '字典降序', value: 'desc' },
  { label: '长度升序', value: 'length-asc' },
  { label: '长度降序', value: 'length-desc' }
]

const CASE_OPTIONS = [
  { label: '保持原样', value: 'none' },
  { label: '转小写', value: 'lower' },
  { label: '转大写', value: 'upper' }
]

const SEPARATOR_OPTIONS = [
  { label: '换行', value: '\\n' },
  { label: '逗号', value: ',' },
  { label: '空格', value: ' ' },
  { label: '竖线 |', value: '|' }
]`, `const SORT_OPTIONS = [
  { key: 'tools.ui.listSortNone', value: 'none' },
  { key: 'tools.ui.listSortAsc', value: 'asc' },
  { key: 'tools.ui.listSortDesc', value: 'desc' },
  { key: 'tools.ui.listSortLengthAsc', value: 'length-asc' },
  { key: 'tools.ui.listSortLengthDesc', value: 'length-desc' }
]

const CASE_OPTIONS = [
  { key: 'tools.ui.listCaseNone', value: 'none' },
  { key: 'tools.ui.listCaseLower', value: 'lower' },
  { key: 'tools.ui.listCaseUpper', value: 'upper' }
]

const SEPARATOR_OPTIONS = [
  { key: 'tools.ui.listSepNewline', value: '\\n' },
  { key: 'tools.ui.listSepComma', value: ',' },
  { key: 'tools.ui.listSepSpace', value: ' ' },
  { key: 'tools.ui.listSepPipe', value: '|' }
]`],
  [`    const options = ref<ListTransformOptions>({ ...DEFAULT_LIST_OPTIONS })`,
   `    const options = ref<ListTransformOptions>({ ...DEFAULT_LIST_OPTIONS })
    const withLabels = (opts: Array<{ key: string; value: string }>) => opts.map((o) => ({ label: t(o.key), value: o.value }))`],
  ['去首尾空白', "{t('tools.ui.listTrim')}"],
  ['去空行', "{t('tools.ui.listRemoveEmpty')}"],
  ['\n              去重\n', "\n              {t('tools.ui.listDedupe')}\n"],
  ['<span class="tool-plain__label">排序</span>', '<span class="tool-plain__label">{t(\'tools.ui.listSort\')}</span>'],
  ['options={SORT_OPTIONS}', 'options={withLabels(SORT_OPTIONS)}'],
  ['<span class="tool-plain__label">大小写</span>', '<span class="tool-plain__label">{t(\'tools.ui.listCase\')}</span>'],
  ['options={CASE_OPTIONS}', 'options={withLabels(CASE_OPTIONS)}'],
  ['<span class="tool-plain__label">分隔符</span>', '<span class="tool-plain__label">{t(\'tools.ui.listSeparator\')}</span>'],
  ['options={SEPARATOR_OPTIONS}', 'options={withLabels(SEPARATOR_OPTIONS)}'],
  ['<span class="tool-plain__label">前缀</span>', '<span class="tool-plain__label">{t(\'tools.ui.listPrefix\')}</span>'],
  [`placeholder="如 '"`, `placeholder={t('tools.ui.listPrefixPlaceholder')}`],
  ['<span class="tool-plain__label">后缀</span>', '<span class="tool-plain__label">{t(\'tools.ui.listSuffix\')}</span>'],
  [`placeholder="如 ',"`, `placeholder={t('tools.ui.listSuffixPlaceholder')}`],
  ['<span class="tool-plain__label">输入（每行一项）</span>', '<span class="tool-plain__label">{t(\'tools.ui.listInputLabel\')}</span>'],
  ['<span class="tool-plain__label">输出</span>', '<span class="tool-plain__label">{t(\'tools.ui.outputLabel\')}</span>'],
  ["copyText(output.value, '已复制结果')", "copyText(output.value, t('tools.ui.copiedResult'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
])
