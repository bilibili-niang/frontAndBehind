/** landing 补漏：首轮多行锚点 MISS 的剩余项（单行锚点，K=sharePublic.landing）。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/components/landing/'
const K = 'sharePublic.landing.'
const missed = []
const patch = (file, reps) => {
  let src = fs.readFileSync(root + file, 'utf8')
  for (const [from, to] of reps) {
    if (!src.includes(from)) { missed.push(`${file}: ${from}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(root + file, src)
}
patch('HeroSection.tsx', [
  ['<div key={item.label} class="hero-section__stat">', '<div key={item.key} class="hero-section__stat">'],
  ['              搜索资源', `              {t('${K}searchBtn')}`],
])
patch('HotResourcesSection.tsx', [
  ['                查看全部资源 →', `                {t('${K}viewAll')}`],
])
patch('BottomRevealSection.tsx', [
  ["        title: '持续更新',", `        title: t('${K}cta1Title'),`],
  ["        desc: '爬取管线每日收录新资源'", `        desc: t('${K}cta1Desc')`],
  ["        title: '多平台覆盖',", `        title: t('${K}cta2Title'),`],
  ["        desc: '阿里 / 夸克 / 百度等主流网盘一站聚合'", `        desc: t('${K}cta2Desc')`],
  ["        title: '失效检测',", `        title: t('${K}cta3Title'),`],
  ["        desc: '链接健康实时检测，失效自动标记'", `        desc: t('${K}cta3Desc')`],
  ['              浏览无需注册，资源持续更新，失效链接自动检测标记。', `              {t('${K}ctaDesc')}`],
  ['              立即浏览资源', `              {t('${K}ctaBrowse')}`],
  ['              创建账号', `              {t('${K}ctaSignup')}`],
])
patch('LandingHeader.tsx', [
  ['                    登录', `                    {t('${K}login')}`],
  ['                    注册', `                    {t('${K}register')}`],
])
console.log('missed =', missed.length)
missed.forEach(m => console.log('  MISS', m))
