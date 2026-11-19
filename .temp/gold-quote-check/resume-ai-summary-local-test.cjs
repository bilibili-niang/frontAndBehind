// 本地验证 AI 概要新实现（匿名可调 + 真 LLM + 长度）
const BASE = 'http://localhost:3279'
const ID = '4c90834375994fc9aae9fe24b70c2298'

async function call(label) {
  const t0 = Date.now()
  const r = await fetch(`${BASE}/api/resume-ai/summary/${ID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(300000)
  })
  const j = await r.json().catch(() => null)
  const ms = Date.now() - t0
  console.log(`[${label}] HTTP ${r.status} | ${ms}ms | success=${j?.success} | msg=${j?.msg}`)
  const s = j?.data?.summary
  if (s) {
    console.log(`  长度=${s.length} 字`)
    console.log('  ---')
    console.log(s.split('\n').map((l) => '  | ' + l).join('\n'))
    console.log('  ---')
  } else {
    console.log('  data=' + JSON.stringify(j?.data).slice(0, 200))
  }
  return s
}

async function main() {
  // 1) 匿名（分享页访客口径，原实现会 401）
  const s1 = await call('匿名首调')
  // 2) 二次调用应命中缓存（耗时应远小于首调）
  const s2 = await call('二次(缓存)')
  // 3) 不存在/未公开的 id 应 404 防枚举
  const r3 = await fetch(`${BASE}/api/resume-ai/summary/nonexistent-id-xyz`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000)
  })
  const j3 = await r3.json().catch(() => null)
  console.log(`[防枚举] HTTP ${r3.status} | msg=${j3?.msg}`)

  console.log('\n=== 判定 ===')
  const pass = []
  const fail = []
  const ck = (c, m) => (c ? pass : fail).push(m)
  ck(!!s1 && s1.length >= 250, `概要长度 ${s1?.length} >= 250（原为 22）`)
  ck(s1 === s2, '二次调用命中缓存（内容一致）')
  ck(r3.status === 404 || j3?.success === false, '未公开 id 被拒（防枚举）')
  pass.forEach((m) => console.log('  PASS ' + m))
  fail.forEach((m) => console.log('  FAIL ' + m))
  if (fail.length) process.exit(1)
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
