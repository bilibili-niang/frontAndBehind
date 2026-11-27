/** 文本类 9 页批量 i18n 接入。锚点精确匹配，逐页写盘。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'

const missed = []
const edit = (key, replacements, opts = {}) => {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')
  if (opts.skipIfDone && src.includes("t('tools.item.")) { console.log('skip (done)', key); return }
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
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('lorem-ipsum-generator', [], { skipIfDone: true })

edit('text-statistics', [
  ["{ label: '字符数（含空白）'", "{ label: t('tools.ui.statCharsWithSpace')"],
  ["{ label: '字符数（不含空白）'", "{ label: t('tools.ui.statCharsNoSpace')"],
  ["{ label: '字数（中文按字 + 英文按词）'", "{ label: t('tools.ui.statWords')"],
  ["{ label: '中文字符'", "{ label: t('tools.ui.statCJK')"],
  ["{ label: '行数'", "{ label: t('tools.ui.statLines')"],
  ["{ label: '段落数'", "{ label: t('tools.ui.statParagraphs')"],
  ["{ label: '句子数'", "{ label: t('tools.ui.statSentences')"],
  ["{ label: '字节数（UTF-8）'", "{ label: t('tools.ui.statBytes')"],
  ['<span class="tool-plain__label">文本</span>', "<span class=\"tool-plain__label\">{t('tools.ui.inputLabel')}</span>"],
  ['<span class="tool-plain__label">清洗选项</span>', "<span class=\"tool-plain__label\">{t('tools.ui.cleanOptions')}</span>"],
  ['去控制字符', "{t('tools.ui.cleanControl')}"],
  ['压缩空白', "{t('tools.ui.cleanWhitespace')}"],
  ['\n              去重复行\n', "\n              {t('tools.ui.cleanDupLines')}\n"],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
  ['<span class="tool-plain__label">清洗后文本</span>', "<span class=\"tool-plain__label\">{t('tools.ui.cleanedText')}</span>"],
  ["copyText(cleaned.value, '已复制清洗结果')", "copyText(cleaned.value, t('tools.ui.copiedCleaned'))"],
  ['<Button onClick={() => copyText(cleaned.value, ', '<Button onClick={() => copyText(cleaned.value, '],
  ['}>复制</Button>', "}>{t('tools.ui.copyShort')}</Button>"],
])

edit('emoji-picker', [
  ["const activeGroup = ref('全部')", "const activeGroup = ref('')"],
  ["const groups = computed(() => ['全部', ...EMOJI_GROUPS.map((g) => g.group)])",
   "const groups = computed(() => ['', ...EMOJI_GROUPS.map((g) => g.group)])"],
  ["activeGroup.value === '全部' || g.group === activeGroup.value", "!activeGroup.value || g.group === activeGroup.value"],
  ['placeholder="搜索名称或关键词，如 猫 / fire…"', "placeholder={t('tools.ui.emojiSearchPlaceholder')}"],
  ["copyText(selected.value?.emoji ?? '', '已复制 Emoji')", "copyText(selected.value?.emoji ?? '', t('tools.ui.copiedEmoji'))"],
  ['<span class="unit-pane__row-name">名称</span>', "<span class=\"unit-pane__row-name\">{t('tools.ui.emojiName')}</span>"],
  ["copyText(detail.value?.codePoints ?? '', '已复制码点')", "copyText(detail.value?.codePoints ?? '', t('tools.ui.copiedCodePoints'))"],
  ['<span class="unit-pane__row-name">码点</span>', "<span class=\"unit-pane__row-name\">{t('tools.ui.emojiCodePoints')}</span>"],
  ["copyText(detail.value?.surrogate ?? '', '已复制代理对转义')", "copyText(detail.value?.surrogate ?? '', t('tools.ui.copiedSurrogate'))"],
  ['<span class="unit-pane__row-name">UTF-16 代理对</span>', "<span class=\"unit-pane__row-name\">{t('tools.ui.emojiSurrogate')}</span>"],
  ['copyText(item.emoji, `已复制 ${item.emoji}`)', "copyText(item.emoji, t('tools.ui.copiedUnit', { name: item.emoji }))"],
  ['<p class="tool-plain__label">没有匹配的 Emoji</p>', "<p class=\"tool-plain__label\">{t('tools.ui.emojiNoMatch')}</p>"],
])

edit('string-obfuscator', [
  ["<Radio.Button value=\"obfuscate\">混淆</Radio.Button>", "<Radio.Button value=\"obfuscate\">{t('tools.ui.obfuscate')}</Radio.Button>"],
  ['<Radio.Button value="strip">清除零宽字符</Radio.Button>', '<Radio.Button value="strip">{t(\'tools.ui.stripZeroWidth\')}</Radio.Button>'],
  ['<span class="tool-plain__label">每 N 个字符插一个</span>', "<span class=\"tool-plain__label\">{t('tools.ui.obfuscateEvery')}</span>"],
  ["<span class=\"tool-plain__label\">输入{mode.value === 'strip' ? `（${hiddenCount.value}零宽字符）` : ''}</span>",
   "<span class=\"tool-plain__label\">{t('tools.ui.inputLabel')}{mode.value === 'strip' ? t('tools.ui.hiddenCount', { count: hiddenCount.value }) : ''}</span>"],
  ["copyText(output.value, '已复制结果')", "copyText(output.value, t('tools.ui.copiedResult'))"],
  ['\n              复制\n', "\n              {t('tools.ui.copyShort')}\n"],
])

edit('text-diff', [
  ['<span class="tool-plain__label">左（原始）</span>', "<span class=\"tool-plain__label\">{t('tools.ui.diffLeft')}</span>"],
  ['<span class="tool-plain__label">右（修改）</span>', "<span class=\"tool-plain__label\">{t('tools.ui.diffRight')}</span>"],
  ['<Tag color="green">+{result.value.stats.added} 行新增</Tag>', '<Tag color="green">{t(\'tools.ui.diffAdded\', { count: result.value.stats.added })}</Tag>'],
  ['<Tag color="red">-{result.value.stats.removed} 行删除</Tag>', '<Tag color="red">{t(\'tools.ui.diffRemoved\', { count: result.value.stats.removed })}</Tag>'],
  ['<Tag>{result.value.stats.unchanged} 行相同</Tag>', '<Tag>{t(\'tools.ui.diffUnchanged\', { count: result.value.stats.unchanged })}</Tag>'],
])

edit('numeronym-generator', [
  ['<span class="tool-plain__label">输入（每行一个或多个单词）</span>', "<span class=\"tool-plain__label\">{t('tools.ui.numeronymInput')}</span>"],
  ['<span class="tool-plain__label">输出</span>', "<span class=\"tool-plain__label\">{t('tools.ui.outputLabel')}</span>"],
  ["copyText(output.value, '已复制结果')", "copyText(output.value, t('tools.ui.copiedResult'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
])

edit('ascii-text-drawer', [
  ['<span class="tool-plain__label">文本（A-Z 0-9 与 ! ? . - _）</span>', "<span class=\"tool-plain__label\">{t('tools.ui.asciiTextLabel')}</span>"],
  ['placeholder="如 ZANDIAN"', "placeholder={t('tools.ui.asciiPlaceholder')}"],
  ['<span class="tool-plain__label">填充字符（1 位）</span>', "<span class=\"tool-plain__label\">{t('tools.ui.asciiFillLabel')}</span>"],
  ["copyText(art.value, '已复制字符画')", "copyText(art.value, t('tools.ui.copiedAscii'))"],
  ['\n              复制\n', "\n              {t('tools.ui.copyShort')}\n"],
])

edit('martian-text-generator', [
  ['<span class="tool-plain__label">输入</span>', "<span class=\"tool-plain__label\">{t('tools.ui.inputLabel')}</span>"],
  ['<span class="tool-plain__label">火星文</span>', "<span class=\"tool-plain__label\">{t('tools.item.martian-text-generator.title')}</span>"],
  ["copyText(output.value, '已复制火星文')", "copyText(output.value, t('tools.ui.copiedMartian'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
  ["<p class=\"tool-plain__label\">说明：映射表为常用趣味异体字，非严谨文字学转换。</p>", "<p class=\"tool-plain__label\">{t('tools.ui.martianNote')}</p>"],
])

edit('simplified-traditional-converter', [
  ['<Radio.Button value="toTraditional">简 → 繁</Radio.Button>', '<Radio.Button value="toTraditional">{t(\'tools.ui.simplifiedToTraditional\')}</Radio.Button>'],
  ['<Radio.Button value="toSimplified">繁 → 简</Radio.Button>', '<Radio.Button value="toSimplified">{t(\'tools.ui.traditionalToSimplified\')}</Radio.Button>'],
  ["<span class=\"tool-plain__label\">{direction.value === 'toTraditional' ? '简体' : '繁体'}</span>",
   "<span class=\"tool-plain__label\">{direction.value === 'toTraditional' ? t('tools.ui.simplified') : t('tools.ui.traditional')}</span>"],
  ["<span class=\"tool-plain__label\">{direction.value === 'toTraditional' ? '繁体' : '简体'}</span>",
   "<span class=\"tool-plain__label\">{direction.value === 'toTraditional' ? t('tools.ui.traditional') : t('tools.ui.simplified')}</span>"],
  ["copyText(output.value, '已复制结果')", "copyText(output.value, t('tools.ui.copiedResult'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
