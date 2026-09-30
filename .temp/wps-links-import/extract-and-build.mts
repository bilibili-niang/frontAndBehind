/**
 * .docs/wps 两个 WPS 文档 → 提取（标题, 夸克链接）对 → 去重 → 生成导入用 xlsx
 *
 * 文档结构：站长的分享合集（标题 + 链接：URL 混排，HYPERLINK 域产生「域代码 + 显示文本」双份 URL）。
 * .wps 为旧 OLE 复合文档，文本以 UTF-16LE 连续存储——按可打印字符游程扫描提取全文，
 * 再按 URL 出现位置切分，取两链接之间的文本段清洗为标题。
 *
 * 口径：只导 QUARK（PLATFORM_PATTERNS 无 XUNLEI，迅雷链接会落 OTHER 脏平台，另行决策）；
 * 12 位 hex 不完整的链接视为截断噪声丢弃；同 id 首次出现为准（其前文即标题上下文）。
 *
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/wps-links-import/extract-and-build.mts
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
const ExcelJS = req('exceljs')

const DOCS = [
  path.resolve(dir, '../../.docs/wps/夸克网盘——高清电视剧、电影、动漫分享.wps'),
  path.resolve(dir, '../../.docs/wps/迅雷网盘——高清电视剧、电影、动漫分享.wps'),
]
const OUT_XLSX = path.resolve(dir, 'wps-links.xlsx')
const OUT_PAIRS = path.resolve(dir, 'pairs.json')

/** UTF-16LE 游程扫描提取全文（可打印 ASCII + CJK + 常用中文标点） */
function extractText(buf: Buffer): string {
  const parts: string[] = []
  let cur = ''
  let i = 0
  const n = buf.length
  while (i + 1 < n) {
    const ch = buf[i] | (buf[i + 1] << 8)
    const printable =
      (ch >= 0x20 && ch <= 0x7e) ||
      (ch >= 0x4e00 && ch <= 0x9fff) ||
      [0x3001, 0x3002, 0xff08, 0xff09, 0xff1a, 0xff1b, 0xff0c, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x3010, 0x3011, 0xff5b, 0xff5d, 0xb7].includes(ch)
    if (printable) {
      cur += String.fromCharCode(ch)
      i += 2
    } else if (ch === 0x0d || ch === 0x0a) {
      if (cur) cur += '\n'
      i += 2
    } else {
      if (cur.length >= 8) parts.push(cur)
      cur = ''
      i += 1
    }
  }
  if (cur.length >= 8) parts.push(cur)
  return parts.join('')
}

interface Pair { title: string; url: string; source: string }

/** 从全文提取（标题, 夸克链接）对 */
function extractPairs(text: string, source: string): { pairs: Pair[]; skipped: { truncated: number; noTitle: number } } {
  const re = /(?:https?:)?\/\/pan\.quark\.cn\/s\/([0-9a-f]{12})/g
  const matches: Array<{ id: string; start: number; end: number }> = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    matches.push({ id: m[1], start: m.index, end: m.index + m[0].length })
  }
  const pairs: Pair[] = []
  const seen = new Set<string>()
  const skipped = { truncated: 0, noTitle: 0 }
  for (let k = 0; k < matches.length; k++) {
    const { id, start, end } = matches[k]
    if (seen.has(id)) continue
    // 12 位 hex 后紧跟字母数字 = URL 被游程边界截断拼脏，弃
    const tail = text.slice(end, end + 1)
    if (tail && /[0-9a-zA-Z]/.test(tail)) { skipped.truncated++; continue }
    seen.add(id)
    const chunk = text.slice(k === 0 ? 0 : matches[k - 1].end, start)
    const cleaned = chunk
      .replace(/HYPERLINK\s+"[^"]*"/g, '')
      .replace(/HYPERLINK\s*"?/g, '')
      .replace(/(?:https?:)?\/\/[^\s"'<>]+/g, '')
      .replace(/链接\s*[：:]/g, '')
      .replace(/[\s#·\-—]+$/g, '')
      .replace(/^[\s#·\-—]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    // 标题取段尾（标题紧贴「链接：」标记），段首可能是上一条目的尾部文字
    let title = cleaned.length > 60 ? cleaned.slice(-60) : cleaned
    // 标题质量门：中文资源合集标题须含 ≥2 个 CJK 字符（滤游程噪声如 'Excel" :'、'（2020）'）
    const cjkCount = (title.match(/[\u4e00-\u9fff]/g) || []).length
    if (cjkCount < 2) { skipped.noTitle++; continue }
    pairs.push({ title, url: `https://pan.quark.cn/s/${id}`, source })
  }
  return { pairs, skipped }
}

const all: Pair[] = []
const seenIds = new Set<string>()
for (const file of DOCS) {
  const text = extractText(fs.readFileSync(file))
  const { pairs, skipped } = extractPairs(text, path.basename(file, '.wps'))
  let fresh = 0
  for (const p of pairs) {
    const id = p.url.split('/').pop()!
    if (seenIds.has(id)) continue
    seenIds.add(id)
    all.push(p)
    fresh++
  }
  console.log(`${path.basename(file)}: 提取 ${pairs.length}（截断弃 ${skipped.truncated} / 无标题弃 ${skipped.noTitle}），跨文档去重后新增 ${fresh}`)
}
console.log(`合计去重夸克链接: ${all.length}`)

// xlsx：名称 | 网盘链接（表头命中「名称」+「链接」列映射）
const wb = new ExcelJS.Workbook()
const ws = wb.addWorksheet('资源清单')
ws.addRow(['名称', '网盘链接'])
for (const p of all) ws.addRow([p.title, p.url])
await wb.xlsx.writeFile(OUT_XLSX)
fs.writeFileSync(OUT_PAIRS, JSON.stringify(all, null, 2))
console.log(`已生成 ${OUT_XLSX}`)
process.exit(0)
