/**
 * resume-docx-check — Word 导出产物结构校验 (2026-11-17 编写打磨③)
 * 运行: cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx ../../../.temp/resume-docx-check/check.ts
 * 校验 buildResumeDocx 产物: PK zip 魔数 / word/document.xml 存在 / Markdown 剥语法 / 关键文本齐全
 */
import { buildResumeDocx } from '../../frontApps/packages/resume/src/utils/exportDocx'
import { writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

async function main() {
  const content: any = {
    profile: { name: '测试用户', title: '前端工程师', email: 'a@b.c', phone: '13800000000', location: '上海', summary: '**资深**前端\n- 精通 Vue\n- [链接](https://x.com)', summaryRenderMode: 'markdown' },
    educations: [{ id: 'e1', school: '测试大学', degree: '本科', major: '计算机', startDate: '2018.09', endDate: '2022.06', description: '主修课程', renderMode: 'normal' }],
    experiences: [{ id: 'w1', company: '某厂', position: '工程师', startDate: '2022.07', endDate: '至今', description: '- 做了A\n- 做了**B**', renderMode: 'markdown' }],
    projects: [{ id: 'p1', name: '项目X', role: '负责人', startDate: '2023.01', endDate: '2023.06', description: '描述', link: 'https://x.dev', renderMode: 'normal' }],
    awards: [{ id: 'a1', name: '奖学金', level: '国家级', org: '学校', date: '2021.10', detail: '获奖说明', renderMode: 'normal' }],
    skills: [{ id: 's1', name: 'Vue/TS', renderMode: 'normal' }],
    layout: { order: ['profile', 'educations', 'experiences', 'projects', 'skills', 'awards'] }
  }
  const blob = await buildResumeDocx('测试简历', content)
  const buf = Buffer.from(await blob.arrayBuffer())
  console.log('size:', buf.length, '| type:', blob.type, '| magic:', buf.slice(0, 2).toString('hex'), '(504b=PK zip)')
  const out = 'P:/frontAndBehind/.temp/resume-docx-check/out.docx'
  writeFileSync(out, buf)
  const list = execSync(`unzip -l "${out}"`).toString()
  console.log('has word/document.xml:', list.includes('word/document.xml'))
  const xml = execSync(`unzip -p "${out}" word/document.xml`).toString()
  const checks: Record<string, boolean> = {
    '含姓名': xml.includes('测试用户'),
    '剥粗体(资深且无星号)': xml.includes('资深') && !xml.includes('**资深**'),
    '含至今': xml.includes('至今'),
    '剥列表星号(做了A)': xml.includes('做了A') && !xml.includes('- 做了A'),
    '剥粗B': xml.includes('做了') && !xml.includes('**B**'),
    '剥链接留文字': xml.includes('链接') && !xml.includes('](https'),
    '含教育模块': xml.includes('教育经历'),
    '含获奖模块': xml.includes('获奖'),
    '含技能': xml.includes('Vue/TS')
  }
  let pass = true
  for (const [k, v] of Object.entries(checks)) { console.log((v ? 'PASS' : 'FAIL') + ' -', k); if (!v) pass = false }
  if (!pass) { console.error('SOME CHECKS FAILED'); process.exit(1) }
  console.log('ALL PASS')
}
main().catch(e => { console.error('FAIL:', e.message); process.exit(1) })
