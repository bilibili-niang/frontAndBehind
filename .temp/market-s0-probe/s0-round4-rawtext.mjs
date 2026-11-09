#!/usr/bin/env node
/**
 * S0 四轮：补采原始文本样本（parser 单测 fixture 用）
 * 1. 腾讯行情原始 GBK 文本（sh588000）
 * 2. 新浪行情原始文本（sh588000，带 Referer）
 * 3. 东财 fundsuggest 联想搜索响应形态（key=科创50）
 * 运行：node .temp/market-s0-probe/s0-round4-rawtext.mjs
 */
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const DIR = 'backend/.test/crossPlatformBackend/fixtures/market'

const save = (name, url, text) => {
  writeFileSync(`${DIR}/${name}.json`, JSON.stringify({ meta: { url, fetchedAt: new Date().toISOString(), encoding: 'raw-text' }, body: { raw: text } }, null, 2), 'utf-8')
  console.log(`💾 ${name}.json 已保存（${text.length} 字符）`)
}

// 1. 腾讯（GBK）
{
  const url = 'https://qt.gtimg.cn/q=sh588000'
  const buf = Buffer.from(await (await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) })).arrayBuffer())
  const text = new TextDecoder('gbk').decode(buf)
  console.log('腾讯原始：', text.slice(0, 400))
  save('tencent-quote-raw', url, text)
}
// 2. 新浪（Referer）
{
  const url = 'https://hq.sinajs.cn/list=sh588000'
  const buf = Buffer.from(await (await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://finance.sina.com.cn' }, signal: AbortSignal.timeout(15000) })).arrayBuffer())
  const text = new TextDecoder('gbk').decode(buf)
  console.log('新浪原始：', text.slice(0, 400))
  save('sina-quote-raw', url, text)
}
// 3. fundsuggest
{
  const url = 'https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?key=' + encodeURIComponent('科创50') + '&m=1&pageIndex=0&pageSize=5'
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) })
  const text = new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer()))
  console.log('fundsuggest 原始（前 600）：', text.slice(0, 600))
  save('fundsuggest-kechuang50', url, text)
}
// 4. cls 签名自校验（用 fixture 同参数复算 sign，验证算法实现）
{
  const qs = 'app=CailianpressWeb&category=&last_time=1794211829&os=web&refresh_type=1&rn=20&sv=7.8.3'
  const sha1 = createHash('sha1').update(qs).digest('hex')
  const sign = createHash('md5').update(sha1).digest('hex')
  console.log('cls sign 复算 =', sign, '（fixture 期望 5b4a5c6d08f833a556be64013c1404ef）', sign === '5b4a5c6d08f833a556be64013c1404ef' ? '✅ 一致' : '❌ 不一致')
}
console.log('\n四轮补采完成')
