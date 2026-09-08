/**
 * 实验脚本：抓取本次任务第 1 页搜索结果页，统计每个页面里的真实网盘链接数
 * 回答问题：0 入库是"结果页里没有盘链"还是"有但提取线没抓到"
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/rezero-page-probe.mts
 */
const PAN_PATTERNS: Array<[string, RegExp]> = [
  ['baidu', /pan\.baidu\.com\/s\/[a-zA-Z0-9_-]{4,}/gi],
  ['quark', /pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{4,}/gi],
  ['aliyun', /(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]{4,}/gi],
  ['115', /115\.com\/s\/[a-zA-Z0-9_-]{4,}/gi],
  ['123pan', /123pan\.com\/s\/[a-zA-Z0-9_-]{4,}/gi],
  ['lanzou', /lanzou[a-z]*\.com\/[a-zA-Z0-9_-]{6,}/gi],
  // 意向跳转/掩护页常见形态
  ['pan-gnu', /pan\.baidu\.com\/share\/init\?surl=[a-zA-Z0-9_-]+/gi]
]

// 来自 detail.log：任务 1ccc6b7b 第 1~8 页反复出现的结果 URL（去重后）
const URLS = [
  'http://bt.sosoba.org/xunleidianying',
  'http://bt.sosoba.org/article/6500.html',
  'http://bt.sosoba.org/article/6291.html',
  'https://www.suenen.com/thread-91040.htm',
  'https://suenen.com/thread-59914.htm',
  'https://suenen.com/thread-61365.htm',
  'https://suenen.com/thread-74846.htm',
  'https://suenen.com/thread-32117.htm',
  'https://www.suenen.com/thread-14847.htm'
]

async function main() {
  for (const url of URLS) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36' }
      })
      const html = await res.text()
      const title = html.match(/<title[^>]*>([^<]{0,60})/)?.[1]?.trim() || '(no title)'
      const found: string[] = []
      for (const [name, re] of PAN_PATTERNS) {
        const hits = [...new Set((html.match(re) || []).map(s => s.replace(/[?&].*$/, '')))]
        if (hits.length) found.push(`${name}×${hits.length}`)
      }
      console.log(`${res.status} | 盘链: ${found.length ? found.join(' ') : '0 条'} | ${url}`)
      console.log(`      title: ${title} | 页面大小: ${(html.length / 1024).toFixed(0)}KB`)
    } catch (e: any) {
      console.log(`FAIL | ${e?.message || e} | ${url}`)
    }
  }
}
main()
