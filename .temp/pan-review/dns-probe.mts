import dns from 'node:dns'
import { Resolver } from 'node:dns'
async function probe(resolver, label, host, rounds) {
  let ok = 0, fail = 0
  const errs: string[] = []
  for (let i = 0; i < rounds; i++) {
    try {
      await new Promise<void>((res, rej) => resolver.resolve4(host, (e, a) => e ? rej(e) : res()))
      ok++
    } catch (e: any) {
      fail++
      errs.push(e.code || e.message)
    }
    await new Promise(r => setTimeout(r, 300))
  }
  console.log(label + ': ok=' + ok + ' fail=' + fail + (errs.length ? ' 错误=' + Array.from(new Set(errs)).join(',') : ''))
}
const sys = new Resolver()
const ali = new Resolver()
ali.setServers(['223.5.5.5', '119.29.29.29'])
console.log('=== 系统 DNS ===')
await probe(sys, 'pan.baidu.com', 6)
console.log('=== 阿里/腾讯公共 DNS ===')
await probe(ali, 'pan.baidu.com', 6)
for (let i = 0; i < 3; i++) {
  try {
    const r = await fetch('https://pan.baidu.com/s/18HhnMKHfR2xRqNc7rC21xw', { signal: AbortSignal.timeout(8000) })
    console.log('fetch #' + (i+1) + ': HTTP ' + r.status)
  } catch (e: any) {
    console.log('fetch #' + (i+1) + ': FAIL ' + String(e?.cause?.code || e?.message).slice(0, 50))
  }
  await new Promise(r2 => setTimeout(r2, 800))
}
