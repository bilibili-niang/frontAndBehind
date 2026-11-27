/** 批 AN-landing：landing 家族 6 文件三语化，新增 sharePublic.landing.* 31 键。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const tsvPath = 'Z:/frontAndBehind/.log/2026-11-27/landing-i18n.tsv'
const rows = fs.readFileSync(tsvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((line) => {
  const [key, en, ja, zh] = line.split('\t')
  return { key, en, ja, zh }
})
const K = 'sharePublic.landing.'
const missed = []

// 1) 三语 sharePublic.json 追加 landing 子树（文本插入，保留原格式）
for (const [lang, field] of [['zh-CN', 'zh'], ['en-US', 'en'], ['ja-JP', 'ja']]) {
  const p = `${root}locales/${lang}/sharePublic.json`
  let text = fs.readFileSync(p, 'utf8')
  const json = JSON.parse(text)
  if (json.sharePublic.landing) throw new Error(`${lang}: landing subtree already exists`)
  // 在顶层最后一个键前插入（用 "\n}" 结尾锚点）
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  // 找 sharePublic 域闭合行（"  }"，即倒数第二个非空行）；其前一行是域内最后一个键
  let domainClose = lines.length - 1
  while (domainClose > 0 && lines[domainClose].trim() === '') domainClose--
  if (lines[domainClose].trim() !== '}') throw new Error(`${lang}: unexpected root close`)
  domainClose--
  while (domainClose > 0 && lines[domainClose].trim() === '') domainClose--
  if (lines[domainClose].trim() !== '}') throw new Error(`${lang}: unexpected domain close`)
  // 域内最后一个键行补逗号
  if (!/,\s*$/.test(lines[domainClose - 1])) lines[domainClose - 1] = `${lines[domainClose - 1].replace(/\s+$/, '')},`
  const entries = rows.map((r, i) => {
    const leaf = r.key.slice(K.length)
    const comma = i < rows.length - 1 ? ',' : ''
    return `    "${leaf}": ${JSON.stringify(r[field])}${comma}`
  })
  const insert = ['  "landing": {', ...entries, '  }']
  lines.splice(domainClose, 0, ...insert)
  fs.writeFileSync(p, lines.join(eol))
  const check = JSON.parse(fs.readFileSync(p, 'utf8')).sharePublic.landing
  console.log(lang, 'landing keys:', Object.keys(check).length)
}

// 2) 文件补丁
const patch = (file, reps) => {
  const p = `${root}${file}`
  let src = fs.readFileSync(p, 'utf8')
  for (const [from, to] of reps) {
    if (!src.includes(from)) { missed.push(`${file}: ${JSON.stringify(from).slice(0, 80)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', file)
}

const addI18n = (file, importAnchor, importLine, setupAnchor, setupLine) => [file, [
  [importAnchor, `${importAnchor}\n${importLine}`],
  [setupAnchor, `${setupAnchor}${setupLine}`],
]]

// HeroSection：STAT_LABELS 改为 key 数组，比较分支改 key
patch('components/landing/HeroSection.tsx', [
  ["import { computed, defineComponent, onMounted, ref } from 'vue'", "import { computed, defineComponent, onMounted, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ["const STAT_LABELS = ['已收录资源', '覆盖网盘平台', '影视条目匹配'] as const",
    `const STAT_KEYS = ['${K}statShares', '${K}statPlatforms', '${K}statMovies'] as const`],
  ['  setup() {\n    const router = useRouter()', '  setup() {\n    const { t } = useI18n()\n    const router = useRouter()'],
  [`      return STAT_LABELS.map((label) => {
        let value = '--'
        if (summaryState.value === 'ready' && summary.value) {
          value =
            label === '已收录资源'
              ? String(summary.value.stats.totalShares)
              : label === '覆盖网盘平台'
                ? String(platformCount ?? '--')
                : String(summary.value.stats.movieCount)
        }
        return { label, value }
      })`,
   `      return STAT_KEYS.map((key) => {
        let value = '--'
        if (summaryState.value === 'ready' && summary.value) {
          value =
            key === '${K}statShares'
              ? String(summary.value.stats.totalShares)
              : key === '${K}statPlatforms'
                ? String(platformCount ?? '--')
                : String(summary.value.stats.movieCount)
        }
        return { key, label: t(key), value }
      })`],
  ['{statItems.value.map((item) => (\n              <div key={item.label} class="hero-section__stat">', '{statItems.value.map((item) => (\n              <div key={item.key} class="hero-section__stat">'],
  ['<p class="hero-section__eyebrow" data-animate="fade-up">攒点工具 · 网盘资源社区</p>', `<p class="hero-section__eyebrow" data-animate="fade-up">{t('${K}eyebrow')}</p>`],
  ['找网盘资源，来<span class="hero-section__title-accent">攒点</span>就够了', `{t('${K}titlePre')}<span class="hero-section__title-accent">{t('${K}titleAccent')}</span>{t('${K}titlePost')}`],
  ['汇聚主流网盘的优质资源，链接有效性实时检测，一键直达下载', `{t('${K}subtitle')}`],
  ['placeholder="搜索影视、剧集、电子书…"', `placeholder={t('${K}searchPlaceholder')}`],
  ['aria-label="搜索网盘资源"', `aria-label={t('${K}searchAria')}`],
  ['              搜索资源\n', `              {t('${K}searchBtn')}\n`],
  ['aria-label="平台加载中"', `aria-label={t('${K}platformLoadingAria')}`],
  ['aria-label="统计加载中"', `aria-label={t('${K}statLoadingAria')}`],
])

// HotResourcesSection
patch('components/landing/HotResourcesSection.tsx', [
  ["import { defineComponent, onMounted, ref } from 'vue'", "import { defineComponent, onMounted, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {', '  setup() {\n    const { t } = useI18n()'],
  ['<h2 class="hot-resources-section__title">随机资源</h2>', `<h2 class="hot-resources-section__title">{t('${K}hotTitle')}</h2>`],
  ['<p class="hot-resources-section__desc">每次访问随机换一批，链接有效性实时检测</p>', `<p class="hot-resources-section__desc">{t('${K}hotDesc')}</p>`],
  ['<p class="hot-resources-section__empty">资源整理中，稍后再来看看</p>', `<p class="hot-resources-section__empty">{t('${K}hotEmpty')}</p>`],
  ['                查看全部资源 →\n', `                {t('${K}viewAll')}\n`],
])

// BottomRevealSection：infoItems 改 key
patch('components/landing/BottomRevealSection.tsx', [
  ["import { defineComponent } from 'vue'", "import { defineComponent } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {', '  setup() {\n    const { t } = useI18n()'],
  [`        title: '持续更新',
        desc: '爬取管线每日收录新资源'`,
   `        title: t('${K}cta1Title'),
        desc: t('${K}cta1Desc')`],
  [`        title: '多平台覆盖',
        desc: '阿里 / 夸克 / 百度等主流网盘一站聚合'`,
   `        title: t('${K}cta2Title'),
        desc: t('${K}cta2Desc')`],
  [`        title: '失效检测',
        desc: '链接健康实时检测，失效自动标记'`,
   `        title: t('${K}cta3Title'),
        desc: t('${K}cta3Desc')`],
  ['<h2 class="bottom-reveal-section__title">找资源，从攒点开始</h2>', `<h2 class="bottom-reveal-section__title">{t('${K}ctaTitle')}</h2>`],
  [`              浏览无需注册，资源持续更新，失效链接自动检测标记。
            </p>`, `              {t('${K}ctaDesc')}
            </p>`],
  ['              立即浏览资源\n', `              {t('${K}ctaBrowse')}\n`],
  ['              创建账号\n', `              {t('${K}ctaSignup')}\n`],
])

// FooterSection
patch('components/landing/FooterSection.tsx', [
  ["import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'", "import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {', '  setup() {\n    const { t } = useI18n()'],
  ['aria-label="回到顶部"', `aria-label={t('${K}backTop')}`],
])

// LandingHeader（已有 t）
patch('components/landing/LandingHeader.tsx', [
  ['<div class="landing-header__mobile-menu-group-title">站内经典</div>', `<div class="landing-header__mobile-menu-group-title">{t('${K}classicGroup')}</div>`],
  ['                    登录\n', `                    {t('${K}login')}\n`],
  ['                    注册\n', `                    {t('${K}register')}\n`],
  ['aria-label="菜单"', `aria-label={t('${K}mobileMenu')}`],
])

console.log('missed =', missed.length)
missed.forEach(m => console.log('  MISS', m))
