// 测试不同 Bing 版本和参数
async function testBing(baseUrl, params, label) {
  const url = `${baseUrl}?${new URLSearchParams(params)}`
  console.log(`\n=== ${label} ===`)
  console.log(`URL: ${url}`)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(10000)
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
      results.push({
        url: titleMatch[1],
        title: titleMatch[2].replace(/<[^>]+>/g, '').trim()
      })
    }

    console.log(`Results: ${results.length}`)
    for (const r of results.slice(0, 5)) {
      console.log(`  ${r.title} => ${r.url}`)
    }
    return results
  } catch (e) {
    console.log(`Error: ${e.message}`)
    return []
  }
}

async function main() {
  const query = '疯狂动物城 百度网盘资源'

  // 测试1: 标准 bing.com
  await testBing('https://www.bing.com/search', { q: query, count: '10' }, 'Standard bing.com')

  // 测试2: 带中文市场参数
  await testBing('https://www.bing.com/search', { q: query, count: '10', setmkt: 'zh-CN', setlang: 'zh-Hans' }, 'bing.com with zh-CN market')

  // 测试3: cn.bing.com
  await testBing('https://cn.bing.com/search', { q: query, count: '10' }, 'cn.bing.com')

  // 测试4: global.bing.com
  await testBing('https://global.bing.com/search', { q: query, count: '10', setmkt: 'zh-CN' }, 'global.bing.com with zh-CN')

  // 测试5: 用引号精确匹配
  await testBing('https://www.bing.com/search', { q: '"疯狂动物城" "百度网盘"', count: '10' }, 'Exact match with quotes')
}

main().catch(console.error)
