/**
 * 转换器类薄壳页批量接入 i18n：
 * - ToolPageShell title/description → t('tools.item.<key>.title/desc')
 * - TransformPane placeholder → t('tools.ui.pasteFormatHint', { format }) 或删除走批 Q 通用兜底
 * - emptyHint → 删除（TransformPane 批 Q 已内置 t 兜底）
 * 仅处理结构规整的薄壳页，复杂页手工处理。
 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'

const formatPages = {
  'yaml-to-json-converter': 'YAML', 'json-to-yaml-converter': 'JSON',
  'yaml-to-toml': 'YAML', 'json-to-toml': 'JSON', 'toml-to-json': 'TOML',
  'toml-to-yaml': 'TOML', 'xml-to-json': 'XML', 'json-to-xml': 'JSON',
}
const unitPages = ['length-converter', 'mass-converter', 'area-converter', 'energy-converter']
const natoPage = 'text-to-nato-alphabet'

const patch = (key, kind) => {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')

  // 1) 加 useI18n import（插在 vue import 后）
  if (!src.includes('useI18n')) {
    src = src.replace(/(import \{[^}]*\} from 'vue'\n)/, `$1import { useI18n } from 'vue-i18n'\n`)
  }
  // 2) setup 里加 t（有 setup() { 的页）
  if (/setup\(\)\s*\{/.test(src) && !src.includes('const { t } = useI18n()')) {
    src = src.replace(/(setup\(\)\s*\{\n)/, `$1    const { t } = useI18n()\n`)
  }
  // 3) ToolPageShell title/description
  src = src.replace(
    /<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`
  )
  // 4) placeholder（带格式名的参数化）
  if (kind.format) {
    src = src.replace(
      /placeholder="在此粘贴您的 [^"]*"/g,
      `placeholder={t('tools.ui.pasteFormatHint', { format: '${kind.format}' })}`
    )
  }
  if (kind.nato) {
    src = src.replace(/placeholder="输入文本，如 hello…"/g, `placeholder={t('tools.ui.inputTextHint')}`)
  }
  // 5) emptyHint 删除，走 TransformPane 批 Q 通用兜底
  src = src.replace(/^\s*emptyHint="[^"]*"\n/gm, '')

  fs.writeFileSync(p, src)
  console.log('patched', key)
}

for (const [key, format] of Object.entries(formatPages)) patch(key, { format })
for (const key of unitPages) patch(key, {})
patch(natoPage, { nato: true })
