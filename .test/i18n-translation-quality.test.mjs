/**
 * i18n 译文语言校验（译文质量门禁）
 *
 * 背景：QA 三轮验证只查「键集合齐备」（zh⊆en=ja），未查「译文语言是否正确」，
 * 导致 ja-JP/sharePublic.json 的 landing.* 32 键中文原文漏网。本测试补上这道门禁。
 *
 * 规则：en/ja 的值若与 zh 逐字相同，视为「疑似未翻译」。
 * 排除白名单：品牌名、日语同形词、单位/占位符格式、专有名词、parity 数据值。
 *
 * 运行：cd frontApps/apps/admin && node ../../../.test/i18n-translation-quality.test.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LOCALES = path.resolve(__dirname, '../frontApps/apps/admin/src/locales')

// 合法保留 zh 原文的键（品牌/同形词/单位/专有名词/数据值/parity）
// 用「域文件 → 键路径前缀集合」表达，支持精确键与前缀
const WHITELIST = {
  // 品牌名（全语种保留中文品牌资产）
  '*': [
    'seo.siteName', 'seo.shareDetailTitle', 'seo.shareWorkTitle', 'seo.blogDetailTitle',
    'sharePublic.landing.titleAccent', 'tools.ui.portalTitle'
  ],
  'common.json': ['seo.siteName', 'seo.shareDetailTitle', 'seo.shareWorkTitle', 'seo.blogDetailTitle'],
  'sharePublic.json': ['sharePublic.landing.titleAccent'],
  'tools.json': ['tools.ui.portalTitle'],
  // 日语同形词/单位/格式/专有名词——日语里本就如此书写
  'ja-JP-only': [
    'blog.list.tabNew', 'blog.manage.colActions', 'blog.edit.bubbleItalic', 'blog.edit.unsaved', 'blog.comment.new',
    'car3d.ui.control.airflow.densityLow', 'car3d.ui.control.airflow.densityMedium',
    'car3d.ui.control.airflow.densityHigh', 'car3d.ui.environment.night',
    'common.cronLogStatus.success',
    'core.rangePicker.today', 'core.rangePicker.yesterday', 'core.rangePicker.tomorrow',
    'core.rangePicker.thisYear', 'core.rangePicker.lastYear', 'core.rangePicker.future',
    'core.rangePicker.week.7',
    'dict.country.JP', 'dict.genre.犯罪',
    'holiday.ui.month', 'holiday.ui.yearLabel',
    'market.detail.posHigh', 'market.detail.svgHigh',
    'market.detail.events.verdictTitle', 'market.detail.events.thName',
    'market.detail.events.verdictIdLabel', 'market.detail.events.impactHigh',
    'market.detail.events.impactMedium', 'market.detail.events.impactLow',
    'market.detail.events.settings.costApprox', 'market.detail.events.outlook.yuan',
    'market.detail.events.gold.colProduct', 'market.detail.events.gold.colDirection',
    'market.detail.events.watch.dayChange',
    'market.ui.col.summary', 'market.ui.col.name', 'market.ui.col.operation',
    'market.ui.granularity.day', 'market.ui.granularity.month', 'market.ui.granularity.year',
    'market.ui.conviction.medium', 'market.ui.conviction.low', 'market.ui.hit.hit',
    'market.ui.source.sina', 'market.ui.source.sina7x24', 'market.ui.amount.wan',
    'market.ui.range.year', 'market.ui.chart.hitRate', 'market.ui.gold.unitKg',
    'market.ui.watch.today',
    'perm.field.actions', 'perm.action.save',
    'quiz.ui.anonymous', 'quiz.col.operation', 'quiz.theme.persona.name',
    'setting.providerForm.fName',
    'shareAdmin.col.actions', 'shareAdmin.col.season', 'shareAdmin.health.statTo',
    'shareAdmin.item.save', 'shareAdmin.edge.normal', 'shareAdmin.verb.action',
    'shareAdmin.excel.parsing', 'shareAdmin.excel.skipEmpty',
    'shareAdmin.matchModal.kindComic', 'shareAdmin.matchModal.primaryShort',
    'sharePublic.card.work.yearN', 'sharePublic.card.work.workTag', 'sharePublic.card.quark.recent', 'sharePublic.card.quark.save',
    'tools.ui.mortgagePeriods', 'tools.ui.mortgageCurrency', 'tools.ui.timeUnitSecond',
    'tools.ui.loremParagraphs', 'tools.ui.statLines', 'tools.ui.statParagraphs',
    'tools.ui.traditional', 'tools.ui.tokenCount', 'tools.ui.tokenDigits',
    'tools.ui.bcryptGenerate', 'tools.ui.wysiwygQuote', 'tools.ui.qrContent',
    'tools.ui.svgBgColor', 'tools.ui.svgTextColor', 'tools.ui.benchMin', 'tools.ui.benchMax',
    'weather.precip', 'weather.tempLow',
    'weather.phenomenon.61', 'weather.phenomenon.63', 'weather.phenomenon.65',
    'weather.phenomenon.71', 'weather.phenomenon.73', 'weather.phenomenon.75',
    'workflow.form.save', 'workflow.node.save', 'workflow.editor.save',
    'workflow.editor.flowNode.portTrue'
  ]
}

const ALLOW = new Set([
  ...WHITELIST['*'],
  ...Object.entries(WHITELIST).filter(([k]) => k.endsWith('.json')).flatMap(([, v]) => v),
  ...WHITELIST['ja-JP-only']
])

const flatten = (obj) => {
  const out = {}
  const walk = (o, prefix = '') => {
    for (const [k, v] of Object.entries(o)) {
      const key = prefix ? `${prefix}.${k}` : k
      if (typeof v === 'string') out[key] = v
      else if (v && typeof v === 'object') walk(v, key)
    }
  }
  walk(obj)
  return out
}

const zhDir = path.join(LOCALES, 'zh-CN')
const files = fs.readdirSync(zhDir).filter(f => f.endsWith('.json'))
const violations = []
for (const file of files) {
  const zh = flatten(JSON.parse(fs.readFileSync(path.join(zhDir, file), 'utf8')))
  for (const lang of ['en-US', 'ja-JP']) {
    const p = path.join(LOCALES, lang, file)
    if (!fs.existsSync(p)) continue
    const target = flatten(JSON.parse(fs.readFileSync(p, 'utf8')))
    for (const [key, zhVal] of Object.entries(zh)) {
      if (typeof target[key] !== 'string' || ALLOW.has(key)) continue
      // 空值/键名回退：渲染时显示空白或原始 key（callUnit 曾漏网）
      if (!target[key] || target[key] === key) {
        violations.push(`${lang}/${file} ${key} = EMPTY OR KEYNAME (zh="${zhVal}")`)
      } else if (target[key] === zhVal && /[一-龥]/.test(zhVal)) {
        violations.push(`${lang}/${file} ${key} = "${zhVal}"`)
      }
    }
  }
}

if (violations.length) {
  console.error(`FAIL: ${violations.length} translations identical to zh (possible untranslated):`)
  violations.forEach(v => console.error('  ' + v))
  process.exit(1)
}
console.log(`PASS: no untranslated en/ja values across ${files.length} domains (whitelist: ${ALLOW.size} keys)`)
