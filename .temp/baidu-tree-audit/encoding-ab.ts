/**
 * 实验：同一活链，undici 默认头（不带 accept-encoding）vs 显式 identity
 * 证明百度当前响应在 undici 默认解压路径上损坏
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = process.argv[2] || 'https://pan.baidu.com/s/1qTDDktB6Ef5eqeLbsuyrIg'

async function tryRead(label: string, headers: Record<string, string>) {
  try {
    const res = await fetch(url, { headers, redirect: 'follow' })
    const text = await res.text()
    console.log(`[${label}] status=${res.status} 长度=${text.length} 首字符=${JSON.stringify(text.slice(0, 20))}`)
  } catch (e: any) {
    console.log(`[${label}] 抛错: ${e?.message} | cause=${e?.cause?.code || e?.cause || ''}`)
  }
}

async function main() {
  await tryRead('默认头(undici自动gzip/br)', { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' })
  await new Promise(r => setTimeout(r, 500))
  await tryRead('显式identity          ', { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-encoding': 'identity' })
}

main()
