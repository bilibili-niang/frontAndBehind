/**
 * 国内检索源第二轮 PoC（2026-10-03）：
 * 1) Apple iTunes Search API（country=cn，官方公开零鉴权）
 * 2) 腾讯视频 web 搜索接口
 * 3) 爱奇艺搜索接口
 * 4) 芒果TV 搜索接口
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

async function itunes(q: string) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=movie&country=CN&limit=5`
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const j = await res.json() as any
    console.log(`[iTunes CN movie] ${res.status} | ${j.resultCount} hits`)
    for (const r of (j.results ?? []).slice(0, 4)) {
      console.log('   ', r.trackName, '|', r.releaseDate?.slice(0, 4), '| 艺术家:', r.artistName, '| 封面:', !!r.artworkUrl100)
    }
  } catch (e) {
    console.log(`[iTunes CN] ERR ${(e as Error).message.slice(0, 80)}`)
  }
  // 电视剧分类再试一次
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=tvShow&country=CN&limit=5`
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const j = await res.json() as any
    console.log(`[iTunes CN tvShow] ${res.status} | ${j.resultCount} hits`)
    for (const r of (j.results ?? []).slice(0, 3)) {
      console.log('   ', r.trackName ?? r.collectionName, '|', r.releaseDate?.slice(0, 4))
    }
  } catch (e) {
    console.log(`[iTunes CN tv] ERR ${(e as Error).message.slice(0, 80)}`)
  }
}

async function tencent(q: string) {
  try {
    const res = await fetch('https://pbaccess.video.qq.com/trpc.videosearch.mobile_search.SearchHttp/SvSearchVideo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        Referer: 'https://v.qq.com/'
      },
      body: JSON.stringify({
        has_cache: 1,
        corpus: 'paging',
        scene: 2,
        context: { query: q, page_num: 1, page_size: 5 }
      }),
      signal: AbortSignal.timeout(12000)
    })
    const text = await res.text()
    try {
      const j = JSON.parse(text) as any
      const items = (j?.data?.module_list?.find((m: any) => m?.module_params?.dataset)?.module_params
        ? undefined : undefined) // 结构复杂，先打印顶层
      const list = (j?.data?.module_list ?? []) as any[]
      console.log(`[腾讯视频] ${res.status} | code=${j.code ?? '?'} | module 数=${list.length}`)
      const raw = JSON.stringify(j.data ?? j).slice(0, 300)
      console.log('    sample:', raw)
    } catch {
      console.log(`[腾讯视频] ${res.status} 非JSON: ${text.slice(0, 120)}`)
    }
  } catch (e) {
    console.log(`[腾讯视频] ERR ${(e as Error).message.slice(0, 80)}`)
  }
}

async function iqiyi(q: string) {
  for (const [label, url] of [
    ['mesh', `https://mesh.if.iqiyi.com/portal/lw/search/api/v3/channel/0?key=${encodeURIComponent(q)}&pageSize=5&pageNum=1&ext=%7B%7D`],
    ['search.video', `https://search.video.iqiyi.com/if?key=${encodeURIComponent(q)}&pageNum=1&pageSize=5`]
  ] as const) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: 'https://www.iqiyi.com/' },
        signal: AbortSignal.timeout(12000)
      })
      const text = await res.text()
      let msg = text.slice(0, 150)
      try {
        const j = JSON.parse(text) as any
        msg = `code=${j.code ?? j.QY004 ?? '?'} keys=${Object.keys(j).join(',')}`
      } catch { /* raw */ }
      console.log(`[爱奇艺 ${label}] ${res.status} | ${msg}`)
    } catch (e) {
      console.log(`[爱奇艺 ${label}] ERR ${(e as Error).message.slice(0, 80)}`)
    }
  }
}

async function mango(q: string) {
  const tries = [
    `https://pcw-api.mgtv.com/search/v2/all?keyword=${encodeURIComponent(q)}&page=1&size=5`,
    `https://pcapi.mgtv.com/search/all?keyword=${encodeURIComponent(q)}&page=1&size=5`
  ]
  for (const url of tries) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: 'https://www.mgtv.com/' },
        signal: AbortSignal.timeout(12000)
      })
      const text = await res.text()
      let msg = text.slice(0, 150)
      try {
        const j = JSON.parse(text) as any
        msg = `code=${j.code ?? '?'} keys=${Object.keys(j?.data ?? j).slice(0, 8).join(',')}`
      } catch { /* raw */ }
      console.log(`[芒果TV ${new URL(url).host}] ${res.status} | ${msg}`)
    } catch (e) {
      console.log(`[芒果TV] ERR ${(e as Error).message.slice(0, 80)}`)
    }
  }
}

const q = process.argv[2] ?? '流浪地球'
console.log('====== 关键词:', q, '======')
await itunes(q)
await tencent(q)
await iqiyi(q)
await mango(q)
