const url = 'https://api.fight4beauty.com/api/share/items/versions/e%3Atmdb%3A940721'
const ts = []
for (let i = 0; i < 4; i++) {
  const t0 = Date.now()
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 Chrome/126' } })
    const b = await r.text()
    ts.push({ ms: Date.now() - t0, status: r.status, len: b.length, body: b.slice(0, 300) })
  } catch (e: any) {
    ts.push({ ms: Date.now() - t0, status: 0, len: 0, body: 'FAIL ' + String(e?.cause?.code || e?.message).slice(0, 40) })
  }
}
ts.forEach((t, i) => console.log('#' + (i + 1) + ' ' + t.ms + 'ms HTTP ' + t.status + ' ' + t.len + 'B | ' + t.body))
const ok = ts.filter(t => t.status > 0).sort((a, b) => a.ms - b.ms)
if (ok.length) console.log('最小耗时', ok[0].ms + 'ms，响应:', ok[0].body.slice(0, 400))
