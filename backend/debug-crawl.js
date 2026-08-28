// 模拟完整的爬取流程，打印每一步的详细信息
async function main() {
  // 使用 BingProvider 的逻辑搜索
  const query = '流浪地球3 4K 网盘资源 夸克网盘 百度网盘 阿里云盘'
  const params = new URLSearchParams({
    q: query,
    first: '1',
    count: '10',
    setmkt: 'zh-CN',
    setlang: 'zh-Hans'
  })
  const url = `https://www.bing.com/search?${params}`

  console.log(`Searching: ${url}`)
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'zh-CN,en;q=0.8'
    },
    signal: AbortSignal.timeout(15000)
  })
  const html = await res.text()

  // 提取结果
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
    results.push({ title, url: resultUrl, snippet: snippet.substring(0, 200) })
  }

  console.log(`\nFound ${results.length} results:`)
  for (const r of results) {
    const allText = `${r.url} ${r.title} ${r.snippet}`
    const panMatch = allText.match(/https?:\/\/(?:pan\.(?:baidu|quark|xunlei)|www\.(?:alipan|aliyundrive|123pan)|115|lanzou[a-z]*)\.[a-z]+\/[^\s<>"']*/gi)
    console.log(`\n[${panMatch ? 'PAN!' : '-'}] ${r.title}`)
    console.log(`  URL: ${r.url}`)
    console.log(`  Snippet: ${r.snippet}`)
    if (panMatch) console.log(`  PAN LINKS: ${panMatch.join(', ')}`)
  }

  // 模拟 extractPanLinks
  console.log('\n=== Extract Pan Links ===')
  const panPatterns = {
    ALIYUN: /^https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]{6,}/,
    QUARK: /^https?:\/\/pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{6,}/,
    BAIDU: /^https?:\/\/pan\.baidu\.com\/s\/[a-zA-Z0-9_-]{6,}/,
    XUNLEI: /^https?:\/\/pan\.xunlei\.com\/s\/[a-zA-Z0-9_-]{6,}/,
    PAN_115: /^https?:\/\/(?:www\.)?115\.com\/s\/[a-zA-Z0-9_-]{6,}/,
    PAN_123: /^https?:\/\/(?:www\.)?123pan\.com\/s\/[a-zA-Z0-9_-]{6,}/,
    LANZOU: /^https?:\/\/lanzou[a-z]*\.com\/[a-zA-Z0-9_-]{6,}/
  }
  const urlRegex = /https?:\/\/[^\s<>"']+/gi

  let totalFound = 0
  for (const r of results) {
    const candidates = [r.url, ...(() => { const urls = []; const re = new RegExp(urlRegex.source, 'gi'); let m; while ((m = re.exec(`${r.title} ${r.snippet}`))) urls.push(m[0]); return urls; })()]
    for (const candidate of candidates) {
      for (const [platform, pattern] of Object.entries(panPatterns)) {
        if (pattern.test(candidate)) {
          console.log(`  FOUND: ${platform} => ${candidate}`)
          totalFound++
        }
      }
    }
  }
  console.log(`\nTotal pan links found: ${totalFound}`)
}

main().catch(console.error)
