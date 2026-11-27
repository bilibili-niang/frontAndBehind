/**
 * 全局 i18n 修复收尾：
 * 1) workflow.editor.run（对象键）→ workflow.editor.run.runBtn（字符串）
 * 2) 新增 shareAdmin.item.edges（查看关联）3 语
 * 3) 新增 workflow.run.titleLine（运行标题行）3 语
 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'

// 1) 调用点修正
const p = `${root}views/workflow/edit/index.tsx`
let src = fs.readFileSync(p, 'utf8')
if (!src.includes('bridgeT("workflow.editor.run.runBtn")')) {
  src = src.replace('bridgeT("workflow.editor.run")', 'bridgeT("workflow.editor.run.runBtn")')
  fs.writeFileSync(p, src)
  console.log('workflow runBtn fixed')
} else console.log('workflow runBtn already fixed')

// 2) 三语新增词条（文本插入，保留原格式）
const additions = {
  shareAdmin: {
    key: 'edgesTitle',
    values: {
      'zh-CN': { zh: '查看关联' }, 'en-US': { en: 'View links' }, 'ja-JP': { ja: '関連を見る' },
    },
    newKey: 'edges',
    insertAfter: (text) => {
      const m = /("edgesTitle":\s*"[^"]*",)(\r?\n)/.exec(text)
      if (!m) throw new Error('shareAdmin edgesTitle anchor missing')
      return text.replace(m[0], `${m[1]}${m[2]}      "edges": "__VAL__",${m[2]}`)
    },
  },
  workflow: {
    key: 'runId',
    values: {
      'zh-CN': { zh: '{name} · 运行 #{id}' }, 'en-US': { en: '{name} · Run #{id}' }, 'ja-JP': { ja: '{name} · 実行 #{id}' },
    },
    newKey: 'titleLine',
    insertAfter: (text) => {
      // 在顶层 "editor" 之前插入 "run" 子树（workflow 域当前无顶层 run）
      const m = /(\r?\n)(\s{4}"editor":\s*\{)/.exec(text)
      if (!m) throw new Error('workflow editor anchor missing')
      return text.replace(m[0], `${m[1]}    "run": { "titleLine": "__VAL__" },${m[1]}${m[2]}`)
    },
  },
}

const langField = { 'zh-CN': 'zh', 'en-US': 'en', 'ja-JP': 'ja' }
for (const [domain, cfg] of Object.entries(additions)) {
  for (const lang of ['zh-CN', 'en-US', 'ja-JP']) {
    const p = `${root}locales/${lang}/${domain}.json`
    let text = fs.readFileSync(p, 'utf8')
    const json = JSON.parse(text)
    const rootObj = json[domain]
    // 检查是否已存在（幂等）
    const exists = domain === 'workflow' ? rootObj.run?.titleLine : rootObj.item?.edges
    if (exists) { console.log(`${lang}/${domain}: already exists`); continue }
    const val = cfg.values[lang][langField[lang]]
    text = cfg.insertAfter(text).replace('__VAL__', val.replace(/"/g, '\\"'))
    fs.writeFileSync(p, text)
    const check = JSON.parse(fs.readFileSync(p, 'utf8'))[domain]
    const v = domain === 'workflow' ? check.run?.titleLine : check.item?.edges
    console.log(`${lang}/${domain}:`, v)
  }
}
