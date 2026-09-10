// 对比 Bing 和 DuckDuckGo 的搜索结果
async function main() {
  const query = '流浪地球3 4K 夸克网盘 百度网盘 阿里云盘'

  // Bing 搜索
  console.log('=== BING ===')
  const bingRes = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=10`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
  })
  const bingHtml = await bingRes.text()

  // 提取 Bing 结果
  const bingResults = []
  const itemRegex = /<li\s+class="b_algo"[^>]*>([\s\S]*?)<\/li>/g
  let m
  while ((m = itemRegex.exec(bingHtml)) !== null) {
    const block = m[1]
    const titleMatch = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
    if (!titleMatch) continue
    const url = titleMatch[1]
    const title = titleMatch[2].replace(/<[^>]+>/g, '').trim()
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/)
    const snippet = snippetMatch ? snippetMatch[1].replace(/<[^>]+>/g, '').trim() : ''
    bingResults.push({ title, url, snippet })
  }

  console.log(`Found ${bingResults.length} results`)
  for (const r of bingResults.slice(0, 5)) {
    console.log(`\nTitle: ${r.title}`)
    console.log(`URL: ${r.url}`)
    console.log(`Snippet: ${r.snippet.substring(0, 200)}`)

    // 检查是否有网盘链接
    const allText = `${r.url} ${r.title} ${r.snippet}`
    const panMatch = allText.match(/https?:\/\/(?:pan\.(?:baidu|quark|xunlei)|www\.(?:alipan|aliyundrive|123pan)|115|lanzou[a-z]*)\.[a-z]+\/[^\s<>"']*/gi)
    if (panMatch) console.log(`  >>> PAN LINKS FOUND: ${panMatch.join(', ')}`)
  }

  // DuckDuckGo 搜索（可能失败，只做尝试）
  console.log('\n=== DUCKDUCKGO ===')
  try {
    const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(10000)
    })
    const ddgHtml = await ddgRes.text()
    console.log(`DDG response length: ${ddgHtml.length}`)
    // 提取 DDG 结果
    const ddgResults = []
    const ddgRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g
    while ((m = ddgRegex.exec(ddgHtml)) !== null) {
      ddgResults.push({ url: m[1], title: m[2].replace(/<[^>]+>/g, '').trim() })
    }
    console.log(`DDG found ${ddgResults.length} results`)
    for (const r of ddgResults.slice(0, 3)) {
      console.log(`  ${r.title} => ${r.url}`)
    }
  } catch (e) {
    console.log(`DDG failed: ${e.message}`)
  }
}

main().catch(console.error)
