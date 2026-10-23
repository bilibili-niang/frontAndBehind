/**
 * 百度文件树获取失败复现脚本（2026-10-14 排查用）
 *
 * 背景：用户反馈百度有码分享在管理端探测拿不到文件树，网页端正常。
 * 本脚本逐步复刻 baiduProber.ts 链路，每步打印实际响应，定位卡点：
 *   ① GET 分享页（看 302 目标 / 是否 init 页）
 *   ② 干净会话 init → verify（看 errno / BDCLND）
 *   ③ verify 后重取内容页（看 HTML 里是否有 shareid:"" / share_uk:"" —— 正则实测）
 *   ④ /share/list 根目录（看 errno / list）
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-tree-audit/repro.ts <url> <code>
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

class Jar {
  store = new Map<string, string>()
  collect(res: Response) {
    for (const sc of (res.headers as any).getSetCookie?.() || []) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        const name = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        if (!value) { this.store.delete(name); continue }
        this.store.set(name, value)
      }
    }
  }
  header() { return [...this.store.entries()].map(([k, v]) => `${k}=${v}`).join('; ') }
  get(n: string) { return this.store.get(n) }
  adopt(o: Jar) { for (const [k, v] of o.store.entries()) this.store.set(k, v) }
}

function extractSurl(url: string) {
  return url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)?.[1] || null
}

const log = (...a: any[]) => console.log(...a)

async function main() {
  const [url, code] = process.argv.slice(2)
  if (!url) { console.error('用法: npx tsx repro.ts <分享url> [提取码]'); process.exit(1) }
  const surl = extractSurl(url)
  log('== surl =', surl)

  // ① 首次摸分享页
  const jar = new Jar()
  const r1 = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-encoding': 'identity' }, redirect: 'follow' })
  jar.collect(r1)
  const html1 = await r1.text()
  log(`① 首次 GET status=${r1.status} finalUrl=${r1.url}`)
  log(`   title=${html1.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1]?.trim() || '(无)'}`)
  log(`   长度=${html1.length}  命中init=${/share\/init/.test(r1.url)}  含shareid=${/shareid:"/.test(html1)}  含share_uk=${/share_uk:"/.test(html1)}`)
  log(`   cookieKeys=${[...jar.store.keys()].join(',')}`)

  if (!code) { log('未提供提取码，结束'); return }

  // ② 干净会话 init → verify
  const vjar = new Jar()
  const init = await fetch(`https://pan.baidu.com/share/init?surl=${surl}`, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-encoding': 'identity' } })
  vjar.collect(init); await init.arrayBuffer()
  log(`② init status=${init.status} cookieKeys=${[...vjar.store.keys()].join(',')}`)
  const vres = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', 'accept-encoding': 'identity', referer: `https://pan.baidu.com/s/1${surl}`, ...(vjar.header() ? { cookie: vjar.header() } : {}) },
    body: `pwd=${encodeURIComponent(code)}`,
  })
  vjar.collect(vres)
  const vj: any = await vres.json().catch(() => null)
  log(`   verify status=${vres.status} body=${JSON.stringify(vj)} BDCLND=${vjar.get('BDCLND') ? '有' : '无'}`)
  if (!vj || vj.errno !== 0 || !vjar.get('BDCLND')) { log('   → verify 未成功，链路到此为止'); return }

  // ③ verify 后重取内容页（与 baiduProbe 相同：整体 adopt verify 会话）
  await new Promise(r => setTimeout(r, 300))
  jar.adopt(vjar)
  const r3 = await fetch(url, { headers: { 'user-agent': UA, 'accept-encoding': 'identity', ...(jar.header() ? { cookie: jar.header() } : {}) }, redirect: 'follow' })
  jar.collect(r3)
  const html3 = await r3.text()
  log(`③ 内容页 status=${r3.status} finalUrl=${r3.url} 长度=${html3.length}`)
  const sid = html3.match(/shareid:"([^"]+)"/)?.[1]
  const uk = html3.match(/share_uk:"([^"]+)"/)?.[1]
  log(`   shareid=${sid || '未命中!'}  share_uk=${uk || '未命中!'}`)
  log(`   title=${html3.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1]?.trim() || '(无)'}`)
  // 输出页面里所有疑似 shareid 的写法（看格式是否变了）
  const variants = [...new Set((html3.match(/[A-Za-z_]*shareid[^,\n]{0,40}/gi) || []).slice(0, 8))]
  log(`   shareid相关片段: ${variants.join(' | ') || '(无)'}`)
  const ukVariants = [...new Set((html3.match(/share_?uk[^,\n]{0,40}/gi) || []).slice(0, 8))]
  log(`   uk相关片段: ${ukVariants.join(' | ') || '(无)'}`)
  if (!sid || !uk) {
    log('   → 内容页缺 shareid/uk（这就是"VALID 无树"的直接原因），dump 前 2000 字符到 html-dump.txt')
    const fs = await import('fs')
    fs.writeFileSync(new URL('./html-dump.txt', import.meta.url), html3.slice(0, 50000), 'utf-8')
    return
  }

  // ④ /share/list 根目录
  const lu = `https://pan.baidu.com/share/list?shareid=${sid}&uk=${uk}&page=1&num=100&dir=%2F&root=1`
  const r4 = await fetch(lu, { headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9', accept: 'application/json', 'accept-encoding': 'identity', referer: url, ...(jar.header() ? { cookie: jar.header() } : {}) } })
  jar.collect(r4)
  const lj: any = await r4.json().catch(() => null)
  log(`④ /share/list status=${r4.status} errno=${lj?.errno ?? '非JSON'} listLen=${Array.isArray(lj?.list) ? lj.list.length : '-'} title=${lj?.title || '-'}`)
  if (Array.isArray(lj?.list)) log(`   首条=${JSON.stringify(lj.list[0]).slice(0, 200)}`)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
