import { Resolver } from 'node:dns'
const r = new Resolver()
let ok = 0, fail = 0
for (let i = 0; i < 5; i++) {
  await new Promise<void>((res) => r.resolve4('pan.baidu.com', (e) => { e ? fail++ : ok++; res() }))
  await new Promise(res => setTimeout(res, 400))
}
console.log('系统DNS解析: ok=' + ok + ' fail=' + fail)
for (const u of ['https://pan.baidu.com/', 'https://www.alipan.com/']) {
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(8000) })
    console.log(u + ' → HTTP ' + res.status)
  } catch (e: any) {
    console.log(u + ' → FAIL ' + String(e?.cause?.code || e?.message).slice(0, 50))
  }
}
