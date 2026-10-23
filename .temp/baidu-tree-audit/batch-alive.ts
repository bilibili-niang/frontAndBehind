/**
 * 批量快筛：只跑第①步 GET 分享页（identity），找活链
 * 用法：npx tsx batch-alive.ts <links.txt> [--limit N]
 * links.txt 每行：url code
 */
import * as fs from 'fs'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

async function main() {
  const [file] = process.argv.slice(2)
  const lines = fs.readFileSync(file, 'utf-8').split('\n').map(l => l.trim()).filter(Boolean)
  // 取前 60 条（够筛出活链即可，避免长跑）
  const targets = lines.slice(0, 60)
  const alive: string[] = []
  let done = 0
  for (const line of targets) {
    const [url, code] = line.split(/\s+/)
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-encoding': 'identity' }, redirect: 'follow' })
      const html = await res.text()
      const title = html.match(/<title[^>]*>([^<]{1,80})<\/title>/i)?.[1]?.trim() || ''
      const isInit = /share\/init|请输入提取码/.test(res.url + title)
      done++
      if (res.status === 200 && !/页面不存在|分享的文件已经被取消/.test(title)) {
        alive.push(line)
        console.log(`[活] ${res.status} init=${isInit} ${title.slice(0, 30)} | ${url} ${code || ''}`)
      }
    } catch (e: any) {
      console.log(`[错] ${url} ${e?.message || e}`)
    }
    await new Promise(r => setTimeout(r, 400))
  }
  console.log(`\n== 筛完 ${done} 条，活链 ${alive.length} 条 ==`)
  fs.writeFileSync(new URL('./alive.txt', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), alive.join('\n'), 'utf-8')
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
