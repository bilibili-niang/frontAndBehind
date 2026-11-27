/**
 * 全量同形键审计（比门禁更严格）：
 * 1. en 值含中文（英文版残留中文 = 明确漏翻）
 * 2. ja/zh 归一化后相同（去空格/全半角标点差异）
 * 3. ja 值含中文且与 zh 相似度 > 0.85（近似照抄）
 * 4. 值为空或等于键名（静默回退）
 */
import fs from 'node:fs'
import path from 'node:path'

const LOCALES = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales'
const flatten = (obj) => {
  const out = {}
  const walk = (o, p = '') => {
    for (const [k, v] of Object.entries(o)) {
      const key = p ? `${p}.${k}` : k
      if (typeof v === 'string') out[key] = v
      else if (v && typeof v === 'object') walk(v, key)
    }
  }
  walk(obj)
  return out
}
// 归一化：去所有空格、统一标点、去末尾省略号
const norm = (s) => String(s).replace(/[\s\u3000]/g, '').replace(/[，,、]/g, ',').replace(/[：:]/g, ':').replace(/[（(]/g, '(').replace(/[）)]/g, ')').replace(/[…\.]+$/g, '').toLowerCase()
const sim = (a, b) => {
  // 字符集合 Jaccard 相似度
  const A = new Set(norm(a)), B = new Set(norm(b))
  const inter = [...A].filter(c => B.has(c)).length
  return inter / Math.max(A.size, B.size, 1)
}

const files = fs.readdirSync(path.join(LOCALES, 'zh-CN')).filter(f => f.endsWith('.json'))
const zhAll = {}
for (const f of files) Object.assign(zhAll, flatten(JSON.parse(fs.readFileSync(path.join(LOCALES, 'zh-CN', f), 'utf8'))))

const enCn = [], jaNorm = [], jaSim = [], emptyOrKey = []
for (const f of files) {
  const en = flatten(JSON.parse(fs.readFileSync(path.join(LOCALES, 'en-US', f), 'utf8')))
  const ja = flatten(JSON.parse(fs.readFileSync(path.join(LOCALES, 'ja-JP', f), 'utf8')))
  const tag = f.replace('.json', '')
  for (const [k, v] of Object.entries(en)) {
    if (/[一-龥]/.test(v)) enCn.push(`${tag}.${k} = ${JSON.stringify(v)} (zh=${JSON.stringify(zhAll[tag + '.' + k])})`)
    if (!v || v === k) emptyOrKey.push(`en/${f} ${k}`)
  }
  for (const [k, v] of Object.entries(ja)) {
    if (!v || v === k) emptyOrKey.push(`ja/${f} ${k}`)
    const zh = zhAll[tag + '.' + k]
    if (typeof zh !== 'string') continue
    if (norm(v) === norm(zh) && /[一-龥]/.test(zh)) jaNorm.push(`${tag}.${k} = ${JSON.stringify(v)}`)
    else if (v !== zh && /[一-龥]/.test(v) && sim(v, zh) > 0.85) jaSim.push(`${tag}.${k} ja=${JSON.stringify(v)} zh=${JSON.stringify(zh)} sim=${sim(v, zh).toFixed(2)}`)
  }
}

console.log('=== 1. en 值含中文 (' + enCn.length + ') ===')
enCn.slice(0, 60).forEach(x => console.log('  ' + x))
console.log('=== 2. ja/zh 归一化后相同 (' + jaNorm.length + ') ===')
jaNorm.slice(0, 60).forEach(x => console.log('  ' + x))
console.log('=== 3. ja/zh 高相似 (>0.85, ' + jaSim.length + ') ===')
jaSim.slice(0, 40).forEach(x => console.log('  ' + x))
console.log('=== 4. 空值或键名回退 (' + emptyOrKey.length + ') ===')
emptyOrKey.slice(0, 30).forEach(x => console.log('  ' + x))
