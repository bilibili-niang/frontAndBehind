/** 转换器类中等复杂度 5 页：base/roman/base64-string/text-to-binary/text-to-unicode */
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

edit('base-converter', [
  ["const RADIX_OPTIONS = Array.from({ length: 35 }, (_, i) => ({\n  label: `${i + 2} 进制`,\n  value: i + 2\n}))",
   "// 标签在 setup 内按当前语言生成（见 radixOptions）"],
  ["<span class=\"tool-plain__label\">数字</span>", "<span class=\"tool-plain__label\">{t('tools.ui.baseNumber')}</span>"],
  ['placeholder="如 255 或 ff"', "placeholder={t('tools.ui.baseNumberPlaceholder')}"],
  ["<span class=\"tool-plain__label\">输入进制</span>", "<span class=\"tool-plain__label\">{t('tools.ui.baseFromRadix')}</span>"],
  ["<span class=\"tool-plain__label\">目标进制</span>", "<span class=\"tool-plain__label\">{t('tools.ui.baseToRadix')}</span>"],
  ['options={RADIX_OPTIONS}', 'options={radixOptions.value}'],
  ["<span class=\"tool-plain__label\">目标结果</span>", "<span class=\"tool-plain__label\">{t('tools.ui.baseResult')}</span>"],
  ["<span class=\"tool-plain__label\">常用进制</span>", "<span class=\"tool-plain__label\">{t('tools.ui.baseCommon')}</span>"],
])

edit('roman-numeral-converter', [
  ['<Radio.Button value="toRoman">数字 → 罗马</Radio.Button>', '<Radio.Button value="toRoman">{t(\'tools.ui.romanToRoman\')}</Radio.Button>'],
  ['<Radio.Button value="toNumber">罗马 → 数字</Radio.Button>', '<Radio.Button value="toNumber">{t(\'tools.ui.romanToNumber\')}</Radio.Button>'],
  ["direction.value === 'toRoman' ? '输入 1~3999 的整数，如 2026…' : '输入罗马数字，如 MMXXVI…'",
   "direction.value === 'toRoman' ? t('tools.ui.romanHintToRoman') : t('tools.ui.romanHintToNumber')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])

edit('base64-string-converter', [
  ['<Radio.Button value="encode">编码</Radio.Button>', '<Radio.Button value="encode">{t(\'tools.ui.b64Encode\')}</Radio.Button>'],
  ['<Radio.Button value="decode">解码</Radio.Button>', '<Radio.Button value="decode">{t(\'tools.ui.b64Decode\')}</Radio.Button>'],
  ["direction.value === 'encode' ? '在此输入要编码的文本…' : '在此粘贴 Base64 字符串…'",
   "direction.value === 'encode' ? t('tools.ui.b64HintEncode') : t('tools.ui.b64HintDecode')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])

edit('text-to-binary', [
  ['<Radio.Button value="toBinary">文本 → 二进制</Radio.Button>', '<Radio.Button value="toBinary">{t(\'tools.ui.binToBinary\')}</Radio.Button>'],
  ['<Radio.Button value="toText">二进制 → 文本</Radio.Button>', '<Radio.Button value="toText">{t(\'tools.ui.binToText\')}</Radio.Button>'],
  ["direction.value === 'toBinary'\n                ? '输入文本，如 Hello…'\n                : '粘贴 8 位二进制组（空格分隔），如 01001000 01101001…'",
   "direction.value === 'toBinary'\n                ? t('tools.ui.binHintToBinary')\n                : t('tools.ui.binHintToText')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])

edit('text-to-unicode', [
  ['<Radio.Button value="toUnicode">文本 → Unicode</Radio.Button>', '<Radio.Button value="toUnicode">{t(\'tools.ui.uniToUnicode\')}</Radio.Button>'],
  ['<Radio.Button value="toText">Unicode → 文本</Radio.Button>', '<Radio.Button value="toText">{t(\'tools.ui.uniToText\')}</Radio.Button>'],
  ["direction.value === 'toUnicode'\n                ? '输入文本，如 攒点工具…'\n                : '粘贴转义串，如 \\\\u652f\\\\u70b9…'",
   "direction.value === 'toUnicode'\n                ? t('tools.ui.uniHintToUnicode')\n                : t('tools.ui.uniHintToText')"],
  ['emptyHint="输入内容后自动转换"\n', ''],
])
