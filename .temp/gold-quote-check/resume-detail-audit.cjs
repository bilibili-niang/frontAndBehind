// 全栈简历细节审计：全角残留 / 大小写不一致 / 时间线 / 渲染模式
// 只读扫描，不写库
const fs = require('fs')
const path = require('path')

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'resume-view-4c90.json'), 'utf8'))
const resume = JSON.parse(raw.data.data)
const c = resume.content
const t = resume.themeConfig

// 1) 全角字符扫描（含全角句点 U+FF0E、全角逗号、全角冒号等）
const FULLWIDTH = /[\uFF01-\uFF1F\uFF20-\uFF3A\uFF3B-\uFF40\uFF5B-\uFF65\u3000\u3001\u3002\uFF0E\u201C\u201D\u2018\u2019\u300A\u300B\u3008\u3009\u3010\u3011\u300C\u300D\u300E\u300F\uFF08\uFF09\uFF3B\uFF3D\uFF5B\uFF5D]/g
const hits = []
const walk = (obj, trail) => {
  if (typeof obj === 'string') {
    let m
    FULLWIDTH.lastIndex = 0
    while ((m = FULLWIDTH.exec(obj)) !== null) {
      hits.push({ trail, ch: m[0], code: 'U+' + m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0'), ctx: obj.slice(Math.max(0, m.index - 18), m.index + 18) })
    }
    return
  }
  if (Array.isArray(obj)) return obj.forEach((v, i) => walk(v, `${trail}[${i}]`))
  if (obj && typeof obj === 'object') return Object.entries(obj).forEach(([k, v]) => walk(v, trail ? `${trail}.${k}` : k))
}
walk(c, 'content')

console.log('=== 1. 全角字符残留 ===')
if (!hits.length) console.log('  无')
hits.forEach(h => console.log(`  ${h.trail}\n    ${h.code} "${h.ch}"  ...${h.ctx}...`))

// 2) 渲染模式统计
console.log('\n=== 2. 渲染模式分布 ===')
console.log('  profile.summary:', c.profile.summaryRenderMode)
c.experiences.forEach(e => console.log(`  exp ${e.company.slice(0, 10)}: ${e.renderMode || 'normal'}`))
c.projects.forEach(p => console.log(`  proj ${p.name.slice(0, 14)}: ${p.renderMode || 'normal'}`))
c.educations.forEach(e => console.log(`  edu ${e.school}: ${e.renderMode || 'normal'}`))

// 3) 时间线
console.log('\n=== 3. 时间线 ===')
console.log('  教育:', c.educations[0].startDate, '-', c.educations[0].endDate)
c.experiences.forEach(e => console.log(`  工作 ${e.company.slice(0, 12)}: ${e.startDate} - ${e.endDate}`))
c.projects.forEach(p => console.log(`  项目 ${p.name.slice(0, 16)}: ${p.startDate} - ${p.endDate}`))

// 4) skills 顺序
console.log('\n=== 4. 技能条目顺序 ===')
c.skills.forEach((s, i) => console.log(`  ${i + 1}. [${s.id}] ${s.name.slice(0, 46)}${s.name.length > 46 ? '…' : ''}`))

// 5) 大小写/术语一致性扫描
console.log('\n=== 5. 术语大小写可疑项 ===')
const SUSPECT = [
  [/\bNodejs\b/g, 'Nodejs -> Node.js'],
  [/\bai\b/g, 'ai -> AI'],
  [/\bpc\b/g, 'pc -> PC'],
  [/\bantV\b/g, 'antV -> AntV'],
  [/\btaro\b/g, 'taro -> Taro'],
  [/\bvue\b/g, 'vue -> Vue'],
  [/\bjava\b/g, 'java -> Java'],
  [/\bmqtt\b/g, 'mqtt -> MQTT'],
  [/\bvite\b/g, 'vite -> Vite'],
  [/\btsx\b/g, 'tsx (写法词，与框架并列可疑)'],
  [/uniapp/g, 'uniapp -> uni-app'],
  [/Tailwind/g, 'Tailwind CSS（仓库无 Tailwind 依赖，面试风险）']
]
const seen = new Set()
const walkText = (obj, trail) => {
  if (typeof obj === 'string') {
    SUSPECT.forEach(([re, label]) => {
      re.lastIndex = 0
      if (re.test(obj)) {
        const key = trail + '|' + label
        if (!seen.has(key)) { seen.add(key); console.log(`  ${trail}: ${label}\n    ${obj.slice(0, 90)}`) }
      }
    })
    return
  }
  if (Array.isArray(obj)) return obj.forEach((v, i) => walkText(v, `${trail}[${i}]`))
  if (obj && typeof obj === 'object') return Object.entries(obj).forEach(([k, v]) => walkText(v, `${trail}.${k}`))
}
walkText(c, 'content')

// 6) 主题/排版参数
console.log('\n=== 6. 排版参数 ===')
console.log(`  pagePadding=${t.pagePadding} blockPadding=${t.blockPadding} blockGap=${t.blockGap} template=${t.templateId}`)
console.log(`  A4 容量 = 1123 - 2*${t.pagePadding} = ${1123 - 2 * t.pagePadding}px`)
console.log(`  primaryColor=${t.primaryColor}`)

// 7) 关键字段值
console.log('\n=== 7. 头部字段 ===')
console.log('  title(职位):', c.profile.title)
console.log('  简历名:', raw.data.title)
console.log('  summary 行数:', c.profile.summary.split('\n').length)
console.log('  awards:', c.awards.length, ' customModules:', (c.customModules || []).length)
