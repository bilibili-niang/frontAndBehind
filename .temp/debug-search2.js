// 测试不同查询词在 Bing 上的效果
async function searchBing(query) {
  const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&count=10`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
  })
  const html = await res.text()
  const results = []
  const itemRegex = /<li\s+class="b_algo"[^>]*>([\s\S]*?)<\/li>/g
  let m
  while ((m = itemRegex.exec(html)) !== null) {
    const block = m[1]
    const titleMatch = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
    if (!titleMatch) continue
    const resultUrl = titleMatch[1]
    const title = titleMatch[2].replace(/<[^>]+>/g, '').trim()
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/)
    const snippet = snippetMatch ? snippetMatch[1].replace(/<[^>]+>/g, '').trim() : ''

    // 检查是否有网盘链接
    const allText = `${resultUrl} ${title} ${snippet}`
    const panMatch = allText.match(/https?:\/\/(?:pan\.(?:baidu|quark|xunlei)|www\.(?:alipan|aliyundrive|123pan)|115|lanzou[a-z]*)\.[a-z]+\/[^\s<>"']*/gi)
    results.push({ title, url: resultUrl, snippet: snippet.substring(0, 150), panLinks: panMatch || [] })
  }
  return results
}

async function main() {
  const queries = [
    '流浪地球3 百度网盘',
    '流浪地球3 网盘资源',
    '疯狂动物城 百度网盘',
    '穿普拉达的女王 夸克网盘',
    'site:pan.baidu.com 流浪地球3',
    'pan.baidu.com 流浪地球3 4K',
  ]

  for (const q of queries) {
    console.log(`\n=== Query: "${q}" ===`)
    const results = await searchBing(q)
    console.log(`Results: ${results.length}`)
    let hasPan = false
    for (const r of results.slice(0, 3)) {
      console.log(`  [${r.panLinks.length > 0 ? 'PAN!' : '-'}] ${r.title}`)
      console.log(`    URL: ${r.url}`)
      if (r.panLinks.length > 0) {
        hasPan = true
        console.log(`    PAN: ${r.panLinks.join(', ')}`)
      }
    }
    console.log(`  Has pan links: ${hasPan}`)
    // 小延迟避免限流
    await new Promise(r => setTimeout(r, 2000))
  }
}

main().catch(console.error)
