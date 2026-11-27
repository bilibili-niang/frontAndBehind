import fs from 'node:fs'

// ja-JP landing.* 真实日文译文（品牌名「攒点」按约定保留）
// titlePre/titlePost 已是日文、titleAccent 是品牌名，不动
const JA = {
  eyebrow: '攒点工具 · クラウドドライブリソースコミュニティ',
  subtitle: '主要クラウドドライブの質の高いリソースを厳選、リンクの有効性をリアルタイムで確認、ワンクリックでダウンロード',
  searchPlaceholder: '映画・ドラマ・電子書籍を検索…',
  searchAria: 'クラウドドライブリソースを検索',
  searchBtn: '検索',
  platformLoadingAria: 'プラットフォームを読み込み中…',
  statLoadingAria: '統計を読み込み中…',
  statShares: '収録リソース数',
  statPlatforms: '対応クラウドプラットフォーム',
  statMovies: '一致した映画エントリ',
  hotTitle: 'おすすめランダム',
  hotDesc: 'アクセスごとに新しいリソース、リンクの有効性をリアルタイム確認',
  hotEmpty: 'リソースを整理中です。しばらくしてからお越しください',
  viewAll: 'すべてのリソースを見る →',
  cta1Title: '常に更新',
  cta1Desc: '毎日のクロールパイプラインで新着リソースを追加',
  cta2Title: 'マルチプラットフォーム',
  cta2Desc: '阿里雲・Quark・百度など主要クラウドを一元集約',
  cta3Title: 'リンクチェック',
  cta3Desc: 'リンクの状態をリアルタイムで監視し、切れたリンクを自動でマーク',
  ctaTitle: 'リソース探しは攒点から',
  ctaDesc: '登録不要で自由に閲覧、リソースは増え続け、切れたリンクは自動でマーク',
  ctaBrowse: 'リソースを見る',
  ctaSignup: 'アカウントを作成',
  backTop: 'トップへ戻る',
  mobileMenu: 'メニュー',
  classicGroup: '定番サイト',
  login: 'ログイン',
  register: '新規登録'
}

const p = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/ja-JP/sharePublic.json'
const json = JSON.parse(fs.readFileSync(p, 'utf8'))
const landing = json.sharePublic.landing
let n = 0
for (const [k, v] of Object.entries(JA)) {
  if (!landing[k]) throw new Error(`missing key: landing.${k}`)
  landing[k] = v
  n++
}
fs.writeFileSync(p, JSON.stringify(json, null, 2) + '\n')
console.log('patched landing keys:', n)

// 复验：中文值应为 0（titlePre/titlePost 日文、titleAccent 品牌除外）
const after = JSON.parse(fs.readFileSync(p, 'utf8')).sharePublic.landing
const cn = Object.entries(after).filter(([k, v]) => /[一-龥]/.test(v) && !['titleAccent'].includes(k))
console.log('remaining Chinese values:', cn.length, cn.map(([k, v]) => `${k}=${v}`).join(' | '))
