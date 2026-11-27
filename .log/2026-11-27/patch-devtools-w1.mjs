/** 开发工具类 W1：10 个薄壳/简单页批量 i18n。 */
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
  // 多行 title/description（模板字符串）
  src = src.replace(/<ToolPageShell\n\s*title="[^"]*"\n\s*description=\{`[^`]*`\}\n\s*>/g,
    `<ToolPageShell\n        title={t('tools.item.${key}.title')}\n        description={t('tools.item.${key}.desc')}\n      >`)
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('random-port-generator', [
  ['<Button onClick={() => (port.value = randomPort())}>刷新</Button>', '<Button onClick={() => (port.value = randomPort())}>{t(\'tools.ui.refresh\')}</Button>'],
  ["copyText(String(port.value), '已复制端口')", "copyText(String(port.value), t('tools.ui.copiedPort'))"],
  ['\n                复制\n', "\n                {t('tools.ui.copyShort')}\n"],
])

edit('crontab-generator', [
  ["const FIELD_LABELS = ['分（0-59）', '时（0-23）', '日（1-31）', '月（1-12）', '周（0-7，0/7=周日）']",
   "const FIELD_LABEL_KEYS = ['tools.ui.cronFieldMinute', 'tools.ui.cronFieldHour', 'tools.ui.cronFieldDay', 'tools.ui.cronFieldMonth', 'tools.ui.cronFieldWeek']"],
  ["message: '表达式非法：需为 5 字段（分 时 日 月 周），支持 * 、*/n、a-b、a,b,c'", "message: t('tools.ui.cronInvalid')"],
  ["next ? formatDate(next) : '一年内无命中'", "next ? formatDate(next) : t('tools.ui.cronNoMatch')"],
  ['<span class="tool-plain__label">表达式</span>', "<span class=\"tool-plain__label\">{t('tools.ui.cronExpression')}</span>"],
  ["copyText(expr.value.trim(), '已复制表达式')", "copyText(expr.value.trim(), t('tools.ui.copiedExpression'))"],
  ['\n              复制\n', "\n              {t('tools.ui.copyShort')}\n"],
  ['<span class="unit-pane__row-name">下次执行</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.cronNextRun\')}</span>'],
  ['<span class="tool-plain__label">常用模板</span>', "<span class=\"tool-plain__label\">{t('tools.ui.cronTemplates')}</span>"],
  ['<Tag key={i}>{FIELD_LABELS[i]}：{field}</Tag>', "<Tag key={i}>{t(FIELD_LABEL_KEYS[i])}：{field}</Tag>"],
])

edit('json-prettify', [
  ['<Radio.Button value="2">2 空格</Radio.Button>', '<Radio.Button value="2">{t(\'tools.ui.indent2\')}</Radio.Button>'],
  ['<Radio.Button value="4">4 空格</Radio.Button>', '<Radio.Button value="4">{t(\'tools.ui.indent4\')}</Radio.Button>'],
  [`placeholder='在此粘贴原始 JSON，例如：{"hello":"world"}'`, `placeholder={t('tools.ui.jsonPrettifyPlaceholder')}`],
  ['emptyHint="粘贴 JSON 后自动格式化"', "emptyHint={t('tools.ui.jsonPrettifyEmpty')}"],
])

edit('json-minify', [
  ['placeholder="在此粘贴待压缩的 JSON…"', "placeholder={t('tools.ui.jsonMinifyPlaceholder')}"],
  ['emptyHint="粘贴 JSON 后自动压缩"', "emptyHint={t('tools.ui.jsonMinifyEmpty')}"],
])

edit('json-to-csv', [
  [`placeholder='在此粘贴 JSON，如 [{"name":"攒点","wave":2}]'`, `placeholder={t('tools.ui.jsonToCsvPlaceholder')}`],
  ['emptyHint="粘贴 JSON 后自动转换"', "emptyHint={t('tools.ui.jsonToCsvEmpty')}"],
])

edit('markdown-table-to-csv', [
  ['placeholder={\'在此粘贴 Markdown 表格…\\n| 名称 | 波次 |\\n| --- | --- |\\n| 时间计算器 | 1 |\'}', "placeholder={t('tools.ui.mdTablePlaceholder')}"],
  ['emptyHint="粘贴表格后自动转换"', "emptyHint={t('tools.ui.mdTableEmpty')}"],
])

edit('xml-formatter', [
  ['placeholder="在此粘贴您的 XML…"', "placeholder={t('tools.ui.xmlPrettifyPlaceholder')}"],
  ['emptyHint="粘贴内容后自动格式化"', "emptyHint={t('tools.ui.xmlPrettifyEmpty')}"],
])

edit('yaml-prettify', [
  ['placeholder="在此粘贴您的 YAML…"', "placeholder={t('tools.ui.yamlPrettifyPlaceholder')}"],
  ['emptyHint="粘贴内容后自动格式化"', "emptyHint={t('tools.ui.yamlPrettifyEmpty')}"],
])

edit('sql-prettify', [
  ['<span class="tool-plain__label">输入</span>', "<span class=\"tool-plain__label\">{t('tools.ui.inputLabel')}</span>"],
  ['<span class="tool-plain__label">格式化结果</span>', '<span class="tool-plain__label">{t(\'tools.ui.sqlFormatted\')}</span>'],
  ["copyText(output.value, '已复制 SQL')", "copyText(output.value, t('tools.ui.copiedSql'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
])

edit('docker-run-to-docker-compose-converter', [
  ['<p class="tool-plain__label">输入命令后自动转换</p>', '<p class="tool-plain__label">{t(\'tools.ui.dockerHint\')}</p>'],
  ["copyText(result.value?.ok ? result.value.yaml : '', '已复制 compose 配置')", "copyText(result.value?.ok ? result.value.yaml : '', t('tools.ui.copiedCompose'))"],
  ['\n                  复制\n', "\n                  {t('tools.ui.copyShort')}\n"],
  ['<Button onClick={download}>下载 docker-compose.yml</Button>', '<Button onClick={download}>{t(\'tools.ui.downloadCompose\')}</Button>'],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
