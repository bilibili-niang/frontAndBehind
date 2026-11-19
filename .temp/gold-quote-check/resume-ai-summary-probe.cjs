// 探测 AI 概要接口当前真实返回（只读，不写库）
const BASE = 'https://api.fight4beauty.com'
const ID = '4c90834375994fc9aae9fe24b70c2298'

async function main() {
  const lr = await fetch(BASE + '/api/user/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }),
    signal: AbortSignal.timeout(20000)
  })
  const lj = await lr.json()
  const tk = lj?.data?.token
  if (!tk) throw new Error('login fail')

  const t0 = Date.now()
  const r = await fetch(BASE + '/api/resume-ai/summary/' + ID, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
    signal: AbortSignal.timeout(60000)
  })
  const j = await r.json()
  const ms = Date.now() - t0
  console.log('HTTP', r.status, '| 耗时', ms + 'ms')
  console.log('success:', j.success, '| msg:', j.msg)
  console.log('provider:', j?.data?.providerName, '| tokensUsed:', j?.data?.tokensUsed)
  console.log('summary 长度:', (j?.data?.summary || '').length)
  console.log('summary 内容:')
  console.log('---')
  console.log(j?.data?.summary)
  console.log('---')

  // 匿名（无 token）能否调用
  const r2 = await fetch(BASE + '/api/resume-ai/summary/' + ID, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30000)
  })
  const j2 = await r2.json().catch(() => null)
  console.log('\n匿名调用:', r2.status, JSON.stringify(j2).slice(0, 160))
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
