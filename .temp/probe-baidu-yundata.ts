/**
 * 百度 init 页 yunData 完整 dump（看需码分享的标题线索）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/probe-baidu-yundata.ts
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1aU4L1BW1N8TRNzAo3FRs_Q'

const main = async () => {
const res = await fetch(url, {
  redirect: 'follow',
  headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9', 'accept-encoding': 'identity' },
  signal: AbortSignal.timeout(12000),
})
const html = await res.text()
console.log(`HTTP ${res.status} finalUrl=${res.url}`)

// 提取 window.yunData = {...}; 的 JSON 体
const m = html.match(/window\.yunData\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/)
if (m) {
  console.log('yunData 原文（前 3000 字符）：')
  console.log(m[1].slice(0, 3000))
} else {
  console.log('yunData 完整块未匹配，fallback：含 yunData 的行')
  const lines = html.split('\n').filter(l => /yunData|locals\.set|shareid/.test(l))
  for (const l of lines.slice(0, 10)) console.log(l.trim().slice(0, 400))
}
}
main()
