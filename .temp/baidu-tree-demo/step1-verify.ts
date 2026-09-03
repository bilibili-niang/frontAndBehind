/**
 * Step 1：verify 提取码 → 解锁后页面 yunData dump
 *
 * 链路（每步打日志，以实测为准）：
 *   ① GET /s/1xxx（follow 302 到 init 提取码页，收 BAIDUID）
 *   ② POST /share/verify?surl=..&t=..&channel=chunlei&web=1&app_id=250528&clienttype=0  body pwd=<码>
 *   ③ 成功 errno:0 + BDCLND cookie → 带 cookie 再 GET /s/1xxx → dump yunData 关键字段
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-tree-demo/step1-verify.ts
 */
import { CookieJar, jarFetch, extractSurl, log, GOLDEN } from './lib'

async function main() {
  const jar = new CookieJar()
  const surl = extractSurl(GOLDEN.url)
  log('INFO', `样本 ${GOLDEN.url}  surl=${surl}  码=${GOLDEN.code}`)

  // ① 先访问一次 init 页，拿 BAIDUID（没 cookie 直接 verify 会 errno -62）
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  const r1 = await jarFetch(initUrl, { jar })
  const html1 = await r1.text()
  log('INFO', `① init 页 HTTP ${r1.status}  html=${(html1.length / 1024).toFixed(0)}KB  cookies=[${jar.names().join(', ')}]`)

  // ② verify 提取码
  const verifyUrl =
    `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}` +
    `&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`
  const r2 = await jarFetch(verifyUrl, {
    jar,
    method: 'POST',
    referer: initUrl,
    headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: `pwd=${GOLDEN.code}&vcode=&vcode_str=`,
  })
  const verifyBody = await r2.text()
  log('INFO', `② verify HTTP ${r2.status}  body=${verifyBody.slice(0, 300)}`)
  log('INFO', `② cookies 现在=[${jar.names().join(', ')}]  BDCLND=${jar.get('BDCLND') ? '✓ 已拿到' : '✗ 未下发'}`)

  let errno: number | null = null
  try { errno = JSON.parse(verifyBody).errno } catch { /* 非 JSON */ }
  if (errno !== 0 || !jar.get('BDCLND')) {
    log('ERROR', `verify 未成功（errno=${errno}），后续内容页大概率拿不到，仍继续观察`)
  }

  // ③ 带 cookie 重访分享链接，看是否直出内容页
  const r3 = await jarFetch(GOLDEN.url, { jar, referer: initUrl })
  const html3 = await r3.text()
  log('INFO', `③ 内容页 HTTP ${r3.status}  finalUrl=${r3.url}  html=${(html3.length / 1024).toFixed(0)}KB`)
  const title = html3.match(/<title[^>]*>([^<]{1,150})<\/title>/i)?.[1]?.trim()
  log('INFO', `③ <title>=${JSON.stringify(title)}`)

  // yunData 提取（Hjson 容错：截到平衡大括号）
  const start = html3.search(/window\.yunData\s*=\s*\{/)
  if (start < 0) {
    log('WARN', '③ 未找到 window.yunData，可能仍卡提取码页或触发安全验证。dump 页面特征：')
    for (const [name, re] of [
      ['输入提取码', /输入提取码/], ['安全验证', /wappass|安全验证/],
      ['shareid', /shareid/], ['file_list', /file_list|fileList/],
    ] as Array<[string, RegExp]>) {
      log('WARN', `  ${name}: ${re.test(html3) ? '✓' : '✗'}`)
    }
    return
  }
  let depth = 0, end = -1
  for (let i = html3.indexOf('{', start); i < html3.length; i++) {
    const c = html3[i]
    if (c === '{') depth++
    else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break } }
  }
  const raw = html3.slice(html3.indexOf('{', start), end)
  log('INFO', `③ yunData 原文 ${(raw.length / 1024).toFixed(1)}KB`)

  // yunData 是 JS 对象字面量（键不带引号），先看形态再决定解析方式：dump 顶层键 + 关键字段原文
  const keys = [...raw.matchAll(/(?:^|[{,]\s*)([A-Za-z_$][\w$]*)\s*:/g)].map(m => m[1])
  log('INFO', `③ yunData 顶层键（前 60 个）: ${[...new Set(keys)].slice(0, 60).join(', ')}`)

  // 逐个挖关键值的原文片段
  for (const field of ['shareid', 'uk', 'sign', 'timestamp', 'server_filename', 'file_list', 'dirList', 'bdstoken']) {
    const m = raw.match(new RegExp(`"?${field}"?\\s*[:=]\\s*([\\s\\S]{0,200}?)[,;\\n]`))
    log('INFO', `③ ${field.padEnd(16)} = ${m ? JSON.stringify(m[1].slice(0, 120)) : '✗ 未找到'}`)
  }

  // file_list 若在，存盘供 step2 用
  const flMatch = raw.match(/file_list"?\s*:\s*(\[[\s\S]*?\])\s*[,}]/)
  if (flMatch) {
    const { writeFileSync } = await import('node:fs')
    const out = `${__dirname}/step1-file-list.raw.json`
    writeFileSync(out, flMatch[1], 'utf8')
    log('INFO', `③ file_list 已存 ${out}（${(flMatch[1].length / 1024).toFixed(1)}KB）`)
  }
}

main().catch(e => { console.error('step1 失败:', e?.message || e); process.exitCode = 1 })
