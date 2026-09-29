/**
 * 115 建树可行性实验（2026-09-29 用户指令「你去尝试过建树吗」）
 *
 * 三条路径实测（每路径 2 个样例，礼貌 UA + 1s 间隔）：
 *   A. 分享页 HTML —— 是否 SSR 内嵌文件数据 / receive_code 线索
 *   B. webapi.115.com/share/snap —— 历史知名分享快照接口（免登录？）
 *   C. 分享页接口变体探测
 * 全程只读 GET，不登录不携带凭据。
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const SAMPLES = [
  { url: 'https://115cdn.com/s/swwbdrd3np7', pwd: 'pb48', title: '德鲁纳酒店' },
  { url: 'https://115.com/s/swh6a463np7?password=t0d2#', pwd: 't0d2', title: '碟中谍5' },
]

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const get = async (url: string) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://115.com/' }, redirect: 'follow' })
  const text = await res.text()
  return { status: res.status, finalUrl: res.url, text }
}

const shareCodeOf = (url: string) => url.match(/\/s\/([a-z0-9]+)/i)?.[1] ?? ''

for (const s of SAMPLES) {
  const code = shareCodeOf(s.url)
  console.log(`\n########## ${s.title} (${code}) ##########`)

  // A. 分享页 HTML
  try {
    const page = await get(s.url)
    console.log(`[A 分享页] status=${page.status} finalUrl=${page.finalUrl.slice(0, 80)} htmlLen=${page.text.length}`)
    const hints = {
      hasFileListKeyword: /file_name|fileName|f_name/.test(page.text),
      hasShareData: /share_data|SHARE_DATA|__INITIAL_STATE__|window\.g/.test(page.text),
      hasReceiveCode: /receive_code["'=:\s]+([a-z0-9]{4,})/i.exec(page.text)?.[1] ?? null,
      hasSnapApiHint: /snap/i.test(page.text),
      invalidText: /分享已被取消|文件已失效|链接已失效/.exec(page.text)?.[0] ?? null,
      titleTag: /<title>([^<]{0,60})<\/title>/.exec(page.text)?.[1] ?? null,
    }
    console.log(`[A 线索] ${JSON.stringify(hints)}`)
  } catch (e: any) { console.log(`[A 分享页] 失败: ${e?.message}`) }
  await sleep(1200)

  // B. webapi snap 快照接口（仅 share_code）
  try {
    const snap = await get(`https://webapi.115.com/share/snap?share_code=${code}&offset=0&limit=20`)
    console.log(`[B snap无receive] status=${snap.status} bodyHead=${snap.text.slice(0, 200).replace(/\s+/g, ' ')}`)
  } catch (e: any) { console.log(`[B snap无receive] 失败: ${e?.message}`) }
  await sleep(1200)

  // B2. webapi snap 带密码参数
  try {
    const snap2 = await get(`https://webapi.115.com/share/snap?share_code=${code}&receive_code=${s.pwd}&offset=0&limit=20`)
    console.log(`[B2 snap密码当receive] status=${snap2.status} bodyHead=${snap2.text.slice(0, 200).replace(/\s+/g, ' ')}`)
  } catch (e: any) { console.log(`[B2 snap密码当receive] 失败: ${e?.message}`) }
  await sleep(1200)
}
console.log('\n实验完成')
process.exit(0)
