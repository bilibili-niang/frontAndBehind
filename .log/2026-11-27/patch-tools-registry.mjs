/** 给 TOOL_REGISTRY 109 行加 labelKey/descKey；TOOL_CATEGORIES 改为带 key 的对象 */
import fs from 'node:fs'
const path = 'Z:/frontAndBehind/frontApps/apps/admin/src/constants/tools.ts'
let src = fs.readFileSync(path, 'utf8')

// 1) ToolMeta 接口加字段（在 title 后）
src = src.replace(
  "  title: string\n  description: string\n",
  "  title: string\n  /** i18n 键：tools.item.<key>.title / .desc（中文 title/description 保留作搜索与兜底） */\n  labelKey: string\n  descKey: string\n  description: string\n"
)

// 2) TOOL_CATEGORIES 数组改为对象（保留 ToolCategory 类型供 filter 用）
const catKey = {
  '备忘录': 'memo', '计算器': 'calculator', '转换器': 'converter', '文本': 'text',
  '图片和视频': 'image_video', '测量计时': 'measure_time', '加密安全': 'crypto_security',
  '网络': 'network', '网页工具': 'web', '开发工具': 'dev', '信息查询': 'info',
}
src = src.replace(
  /export const TOOL_CATEGORIES: ToolCategory\[\] = \[([\s\S]*?)\]/,
  (_all, body) => {
    const cats = [...body.matchAll(/'([^']+)'/g)].map((m) => m[1])
    return 'export const TOOL_CATEGORIES: Array<{ key: string; label: ToolCategory }> = [\n' +
      cats.map((c) => `  { key: '${catKey[c]}', label: '${c}' },`).join('\n') + '\n]'
  }
)

// 3) 109 条注册项：key 后插入 labelKey/descKey
let n = 0
src = src.replace(
  /\{ key: '([^']+)', title: ('[^']+'), description: /g,
  (_all, key, title) => { n++; return `{ key: '${key}', title: ${title}, labelKey: 'tools.item.${key}.title', descKey: 'tools.item.${key}.desc', description: ` }
)
if (n !== 109) throw new Error(`注册项数量异常: ${n}`)

fs.writeFileSync(path, src)
console.log('patched', n, 'tools')
