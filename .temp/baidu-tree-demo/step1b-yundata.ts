/**
 * Step 1b：unlock 后完整 yunData + HTML 里挖 CSR 接口端点线索
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-tree-demo/step1b-yundata.ts
 */
import { CookieJar, jarFetch, extractSurl, log, GOLDEN, sleep } from './lib'

async function main() {
  const jar = new CookieJar()
  const surl = extractSurl(GOLDEN.url)

  // 复刻 step1 已验证的 unlock 链路
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  await jarFetch(initUrl, { jar }).then(r => r.text())
  const r2 = await jarFetch(
    `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`,
    { jar, method: 'POST', referer: initUrl, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: `pwd=${GOLDEN.code}&vcode=&vcode_str=` })
  const vb = await r2.json()
  log('INFO', `verify errno=${vb.errno}  BDCLND=${jar.get('BDCLND')?.slice(0, 30)}…`)
  if (vb.errno !== 0) throw new Error('verify 失败，停止')

  const r3 = await jarFetch(GOLDEN.url, { jar, referer: initUrl })
  const html = await r3.text()
  log('INFO', `内容页 ${r3.status} ${(html.length / 1024).toFixed(0)}KB`)

  // 完整 yunData（壳小，全 dump）
  const start = html.search(/window\.yunData\s*=\s*\{/)
  let depth = 0, end = -1
  for (let i = html.indexOf('{', start); i < html.length; i++) {
    const c = html[i]
    if (c === '{') depth++
    else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break } }
  }
  const raw = html.slice(html.indexOf('{', start), end)
  log('INFO', `完整 yunData 原文：\n${raw}`)

  // HTML 里挖 CSR 接口端点
  log('INFO', 'HTML 接口端点线索：')
  for (const pat of [
    ['share/list', /\/share\/list/g], ['multilist', /multilist/g],
    ['wxlist', /wxlist/g], ['shareinfo', /shareinfo/g],
    ['pthreads/mv', /pthreads\/mv|\/api\/|\/rest\/2\.0/g],
    ['__INITIAL_STATE__', /__INITIAL_STATE__/g], ['locals.mset', /locals\.m?set\(/g],
    ['streaming', /streaming|getlist|file_list_api/g],
  ] as Array<[string, RegExp]>) {
    const count = (html.match(pat[1]) || []).length
    log('INFO', `  ${pat[0].padEnd(18)} ${count ? `✓ ×${count}` : '✗'}`)
  }

  // API 调用上下文样本（每个命中取 120 字符上下文）
  for (const re of [/\/share\/[a-z]*list[^"']{0,80}/g, /\/rest\/2\.0\/[x\/a-z]*/g]) {
    const hits = [...new Set(html.match(re) || [])].slice(0, 8)
    for (const h of hits) log('INFO', `  上下文: ${JSON.stringify(h.slice(0, 100))}`)
  }
}

main().catch(e => { console.error('step1b 失败:', e?.message || e); process.exitCode = 1 })
