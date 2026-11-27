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
