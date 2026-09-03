/**
 * Step 2：unlock 后调 /share/list 拿根目录列表
 *
 * 老牌 web 接口（带 BDCLND cookie + shareid + uk），实测验证：
 *   GET /share/list?shareid=..&uk=..&page=1&num=100&dir=/&root=1
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-tree-demo/step2-list.ts
 */
import { CookieJar, jarFetch, extractSurl, log, GOLDEN } from './lib'

async function main() {
  const jar = new CookieJar()
  const surl = extractSurl(GOLDEN.url)

  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  await jarFetch(initUrl, { jar }).then(r => r.text())
  const r2 = await jarFetch(
    `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`,
    { jar, method: 'POST', referer: initUrl, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: `pwd=${GOLDEN.code}&vcode=&vcode_str=` })
  const vb = await r2.json()
  if (vb.errno !== 0) throw new Error(`verify 失败 errno=${vb.errno}`)
  log('INFO', `verify ✓  randsk=${String(vb.randsk).slice(0, 20)}…`)

  const r3 = await jarFetch(GOLDEN.url, { jar, referer: initUrl })
  const html = await r3.text()
  const shareid = html.match(/shareid:"([^"]+)"/)?.[1]
  const uk = html.match(/share_uk:"([^"]+)"/)?.[1]
  log('INFO', `shareid=${shareid}  share_uk=${uk}`)
  if (!shareid || !uk) throw new Error('yunData 缺 shareid/share_uk')

  // 老接口试根目录
  const listUrl =
    `https://pan.baidu.com/share/list?shareid=${shareid}&uk=${uk}` +
    `&page=1&num=100&dir=${encodeURIComponent('/')}&root=1`
  const r4 = await jarFetch(listUrl, { jar, referer: GOLDEN.url, headers: { accept: 'application/json' } })
  const body = await r4.text()
  log('INFO', `share/list HTTP ${r4.status}  ${(body.length / 1024).toFixed(1)}KB`)
  log('INFO', `body 前 500：\n${body.slice(0, 500)}`)

  try {
    const data = JSON.parse(body)
    if (Array.isArray(data.list)) {
      log('INFO', `✓ list 数组 ${data.list.length} 条`)
      console.table(data.list.slice(0, 20).map((f: any) => ({
        name: String(f.server_filename || f.filename || '').slice(0, 40),
        isdir: f.isdir, size: f.size, path: String(f.path || '').slice(0, 50),
      })))
    } else {
      log('WARN', `errno=${data.errno}，list 非数组`)
    }
  } catch { log('WARN', '响应非 JSON') }
}

main().catch(e => { console.error('step2 失败:', e?.message || e); process.exitCode = 1 })
