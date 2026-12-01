/**
 * 批 2 三语键注入（幂等：键已存在即抛）。
 * 保持 CRLF + 2 空格缩进；只向 sharePublic 根追加兄弟域，不改既有键。
 * 运行：node .temp/c-end-i18n-sweep/add-batch2-keys.mjs（仓库根）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LOCALES = path.resolve(__dirname, '../../frontApps/apps/admin/src/locales')

const SECTIONS = {
  'zh-CN': {
    homeList: {
      searchPlaceholder: '搜索资源标题、描述...',
      allTags: '全部标签',
      sortLatest: '最新收录',
      sortViews: '浏览最多',
      sortUpdated: '最近更新',
      sortRating: '评分最高',
      emptyWorks: '暂无作品'
    },
    rank: {
      tabHot: '热度榜',
      tabWeekly: '近一周上新',
      emptyWeekly: '近一周还没有上新资源'
    },
    search: {
      placeholder: '输入关键词搜索（支持中文名/外文原名）...',
      emptyHint: '输入关键词开始搜索',
      emptyResult: '未找到"{keyword}"相关资源'
    },
    work: {
      saveModalTitle: '保存资源到夸克网盘',
      notFound: '作品不存在或暂无可用版本',
      saveOk: '已保存 {n} 项到「{dir}」',
      saveFail: '「{name}」保存失败：{msg}',
      saveOtherFail: '另有 {n} 项失败',
      emptyFolder: '暂无子文件夹',
      emptyTree: '该资源尚无文件树',
      copyExtract: '复制提取码',
      unknownWork: '未知作品'
    }
  },
  'en-US': {
    homeList: {
      searchPlaceholder: 'Search resource titles and descriptions...',
      allTags: 'All tags',
      sortLatest: 'Newest',
      sortViews: 'Most viewed',
      sortUpdated: 'Recently updated',
      sortRating: 'Highest rated',
      emptyWorks: 'No works yet'
    },
    rank: {
      tabHot: 'Trending',
      tabWeekly: 'New this week',
      emptyWeekly: 'No new resources this week'
    },
    search: {
      placeholder: 'Search keywords (title or original title)...',
      emptyHint: 'Enter a keyword to start searching',
      emptyResult: 'No resources found for "{keyword}"'
    },
    work: {
      saveModalTitle: 'Save resources to Quark drive',
      notFound: 'Work not found or no versions available',
      saveOk: 'Saved {n} items to "{dir}"',
      saveFail: '"{name}" failed to save: {msg}',
      saveOtherFail: '{n} more items failed',
      emptyFolder: 'No subfolders',
      emptyTree: 'No file tree for this resource',
      copyExtract: 'Copy extract code',
      unknownWork: 'Unknown work'
    }
  },
  'ja-JP': {
    homeList: {
      searchPlaceholder: 'リソース名・説明を検索...',
      allTags: 'すべてのタグ',
      sortLatest: '新着順',
      sortViews: '閲覧数順',
      sortUpdated: '更新日順',
      sortRating: '評価順',
      emptyWorks: '作品がありません'
    },
    rank: {
      tabHot: '人気ランキング',
      tabWeekly: '今週の新着',
      emptyWeekly: '今週は新着リソースがありません'
    },
    search: {
      placeholder: 'キーワードで検索（邦題/原題対応）...',
      emptyHint: 'キーワードを入力して検索',
      emptyResult: '"{keyword}" に関連するリソースが見つかりません'
    },
    work: {
      saveModalTitle: 'リソースを夸克ネットワークドライブに保存',
      notFound: '作品が存在しない、または利用可能なバージョンがありません',
      saveOk: '{n} 件を「{dir}」に保存しました',
      saveFail: '「{name}」の保存に失敗：{msg}',
      saveOtherFail: '他 {n} 件が失敗しました',
      emptyFolder: 'サブフォルダがありません',
      emptyTree: 'このリソースにはファイルツリーがありません',
      copyExtract: '抽出コードをコピー',
      unknownWork: '不明な作品'
    }
  }
}

const anchor = '\r\n  }\r\n}\r\n'
for (const [locale, sections] of Object.entries(SECTIONS)) {
  const file = path.join(LOCALES, locale, 'sharePublic.json')
  const text = fs.readFileSync(file, 'utf8')
  const json = JSON.parse(text)
  for (const name of Object.keys(sections)) {
    if (json.sharePublic[name]) throw new Error(`${locale}: sharePublic.${name} already exists`)
  }
  if (!text.endsWith(anchor)) throw new Error(`${locale}: unexpected file tail`)
  const block = Object.entries(sections)
    .map(([name, values]) => {
      const lines = Object.entries(values)
        .map(([key, value]) => `      ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
        .join(',\r\n')
      return `    ${JSON.stringify(name)}: {\r\n${lines}\r\n    }`
    })
    .join(',\r\n')
  const next = text.slice(0, -anchor.length) + ',\r\n' + block + anchor
  JSON.parse(next)
  fs.writeFileSync(file, next, 'utf8')
  console.log(`${locale}: +${Object.values(sections).reduce((n, v) => n + Object.keys(v).length, 0)} keys`)
}
