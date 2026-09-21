/**
 * §5.3 书籍卡化：存量 book/comic 行 googlebooks 批量富化（一次性运维脚本）
 *
 * 对 share_film 中 tmdbId<=0 且 mediaType in (book, comic) 的行，按行标题搜 Google Books，
 * 命中（dice≥0.3 或包含关系守卫，防错配封面）则回填：
 *   - posterPath（书籍封面，books.google.com 绝对 URL，前端 tmdbImageUrl 直通）
 *   - overview / year
 *   - extraMeta 合并 { authors, publisher, volumeId }（保留已有 sizeHint 等字段）
 * 不动 title（行标题是文件树证据名，是用户识别资源的锚点）、不动边。
 *
 * 幂等：已有 posterPath 的行跳过（--force 重刷）；searchBookMeta 自带 10 分钟熔断。
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/enrich-books.mts [--force] [--limit N]
 *   NODE_ENV=production DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303 ../../node_modules/.bin/tsx ...   # 远程（宿主直跑）
 * 配额：googlebooks 免费档 25k/day，两库合计 <1k 次调用，量级安全。
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { searchBookMeta } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/googlebooksProvider.js'
)
const { cleanName, dice } = await import('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher.js')

await db.authenticate()

const args = process.argv.slice(2)
const FORCE = args.includes('--force')
const numArg = (k: string, d: number) => {
  const i = args.indexOf(k)
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : d
}
const LIMIT = numArg('--limit', 0)

// ---- 比对辅助：繁→简折叠（仅比对用，不落库；Google Books 台版/港版条目为繁体）----
const TRAD_TO_SIMP: Record<string, string> = {}
for (const [t, s] of Object.entries({
  異: '异', 廣: '广', 慶: '庆', 龍: '龙', 豐: '丰', 農: '农', 傳: '传', 閒: '闲', 歡: '欢', 實: '实',
  義: '义', 級: '级', 語: '语', 圖: '图', 書: '书', 館: '馆', 學: '学', 國: '国', 個: '个', 們: '们',
  來: '来', 時: '时', 間: '间', 長: '长', 門: '门', 問: '问', 說: '说', 對: '对', 點: '点', 電: '电',
  愛: '爱', 戀: '恋', 戰: '战', 場: '场', 夢: '梦', 見: '见', 覺: '觉', 聽: '听', 寫: '写', 讀: '读',
  錄: '录', 鐵: '铁', 銀: '银', 錯: '错', 開: '开', 關: '关', 閉: '闭', 隨: '随', 際: '际', 難: '难',
  雙: '双', 離: '离', 靈: '灵', 畫: '画', 萬: '万', 絲: '丝', 線: '线', 紅: '红', 綠: '绿', 藥: '药',
  藝: '艺', 觀: '观', 歷: '历', 歸: '归', 當: '当', 類: '类', 題: '题', 麗: '丽', 蘭: '兰', 舊: '旧',
  極: '极', 機: '机', 權: '权', 準: '准', 營: '营', 環: '环', 發: '发', 眾: '众', 種: '种', 積: '积',
  筆: '笔', 節: '节', 簡: '简', 約: '约', 紀: '纪', 組: '组', 結: '结', 絕: '绝', 網: '网', 維: '维',
  總: '总', 縣: '县', 體: '体', 齊: '齐', 衛: '卫', 壓: '压', 廠: '厂', 廢: '废', 彈: '弹', 復: '复',
  憶: '忆', 應: '应', 據: '据', 構: '构', 標: '标', 橋: '桥', 檔: '档', 濟: '济', 災: '灾', 為: '为',
  無: '无', 燒: '烧', 獨: '独', 疊: '叠', 監: '监', 確: '确', 禮: '礼', 稱: '称', 穩: '稳', 窮: '穷',
  範: '范', 純: '纯', 終: '终', 經: '经', 績: '绩', 宮: '宫', 寬: '宽', 導: '导', 層: '层', 屬: '属',
  島: '岛', 師: '师', 幫: '帮', 幹: '干', 強: '强', 彙: '汇', 徵: '征', 憲: '宪', 戲: '戏', 掛: '挂',
  擊: '击', 擺: '摆', 攝: '摄', 敵: '敌', 數: '数', 斷: '断', 橫: '横', 檢: '检', 欄: '栏', 歲: '岁',
  殘: '残', 滅: '灭', 潛: '潜', 牽: '牵', 盤: '盘', 禍: '祸', 統: '统', 縮: '缩', 聯: '联', 與: '与',
  艱: '艰', 術: '术', 裝: '装', 裡: '里', 訪: '访', 詞: '词', 試: '试', 誠: '诚', 論: '论', 諸: '诸',
  識: '识', 議: '议', 貝: '贝', 費: '费', 資: '资', 質: '质', 較: '较', 輔: '辅', 輕: '轻', 輛: '辆',
  轉: '转', 輸: '输', 辦: '办', 週: '周', 遊: '游', 運: '运', 過: '过', 適: '适', 選: '选', 遺: '遗',
  邊: '边', 鄉: '乡', 鄭: '郑', 醫: '医', 釋: '释', 鈴: '铃', 鐘: '钟', 鎮: '镇', 鏈: '链', 霧: '雾',
  靜: '静', 響: '响', 頁: '页', 頂: '顶', 項: '项', 順: '顺', 須: '须', 顏: '颜', 願: '愿', 顧: '顾',
  飯: '饭', 養: '养', 驅: '驱', 驗: '验', 鬆: '松', 魚: '鱼', 鳳: '凤', 鳴: '鸣', 麼: '么', 華: '华',
  業: '业', 東: '东', 軍: '军', 陽: '阳', 陰: '阴', 婦: '妇', 寶: '宝', 編: '编', 練: '练', 繼: '继',
  續: '续', 樂: '乐', 聲: '声', 氣: '气', 雲: '云', 風: '风', 飛: '飞', 馬: '马', 鳥: '鸟', 車: '车',
  壞: '坏', 護: '护', 視: '视', 誤: '误', 誰: '谁', 課: '课', 謝: '谢', 餘: '余', 話: '话', 圓: '圆'
})) TRAD_TO_SIMP[t] = s
const foldTrad = (s: string) => s.replace(/\p{Script=Han}/gu, (ch) => TRAD_TO_SIMP[ch] ?? ch)

/** 剥卷号/册号尾巴（第十四卷 / 卷11 / vol.2 / 第3册），比对与查询都用核心题名 */
const stripVolume = (s: string) =>
  s
    .replace(/第\s*[0-9一二三四五六七八九十百千两]+\s*[卷集话話册冊篇章]/gi, ' ')
    .replace(/[（(\[][^）)\]]*[）)\]]/g, ' ')
    .replace(/(?:vol|v|卷|册)\s*\.?\s*\d{1,3}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const ShareFilm = db.models.ShareFilm
const rows: any[] = await ShareFilm.findAll({
  where: { tmdbId: { [Op.lte]: 0 }, mediaType: { [Op.in]: ['book', 'comic'] } },
  attributes: ['id', 'title', 'mediaType', 'posterPath', 'overview', 'year', 'extraMeta'],
  order: [['createdAt', 'ASC']]
})
const targets = FORCE ? rows : rows.filter((r) => !r.posterPath)
const batch = LIMIT > 0 ? targets.slice(0, LIMIT) : targets
console.log(`book/comic 行 ${rows.length}，待富化 ${targets.length}${LIMIT ? `（--limit 取 ${batch.length}）` : ''}`)

let enriched = 0
let lowSim = 0
let noHit = 0
let failed = 0
for (const row of batch) {
  const title = String(row.title ?? '').trim()
  if (!title) continue
  let hit = null
  try {
    hit = await searchBookMeta(title)
  } catch {
    failed++
    continue
  }
  if (!hit) {
    noHit++
    continue
  }
  // 相似度守卫（繁简折叠 + 卷号剥离后比对）：核心题名 dice≥0.35 或双向包含才认，防错配封面
  const a = foldTrad(cleanName(stripVolume(hit.title)))
  const b = foldTrad(cleanName(stripVolume(title)))
  if (!(b && a && (dice(a, b) >= 0.35 || a.includes(b) || b.includes(a)))) {
    lowSim++
    continue
  }
  const patch: Record<string, unknown> = {
    posterPath: hit.posterPath ?? row.posterPath ?? null,
    overview: hit.overview || row.overview || null,
    year: hit.year ?? row.year ?? null
  }
  // extraMeta 合并（保留 sizeHint 等已有字段）
  const extra: Record<string, unknown> = { ...(row.extraMeta && typeof row.extraMeta === 'object' ? row.extraMeta : {}) }
  if (hit.authors?.length) extra.authors = hit.authors
  if (hit.publisher) extra.publisher = hit.publisher
  if (hit.volumeId) extra.volumeId = hit.volumeId
  if (Object.keys(extra).length) patch.extraMeta = extra
  await row.update(patch)
  enriched++
  await new Promise((r) => setTimeout(r, 250))
}

console.log(`完成：富化 ${enriched} / 未命中 ${noHit} / 低相似跳过 ${lowSim} / 异常 ${failed}（熔断时先等 10 分钟或查反代）`)
const withPoster = await ShareFilm.count({ where: { tmdbId: { [Op.lte]: 0 }, mediaType: { [Op.in]: ['book', 'comic'] }, posterPath: { [Op.ne]: null } } })
console.log(`终态：book/comic 有封面行 ${withPoster}`)
process.exit(0)
