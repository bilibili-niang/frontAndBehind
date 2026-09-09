// 轮询生产：新代码登录返回 { roles }（旧代码返回 { permissions: {...} }）
const PROD = 'https://api.fight4beauty.com/api'
const login = async () => {
  try {
    const res = await fetch(`${PROD}/user/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName: 'admin', password: '123456' }),
      signal: AbortSignal.timeout(8000),
    })
    return await res.json()
  } catch { return null }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
for (let i = 1; i <= 24; i++) {
  const json: any = await login()
  if (json?.success && json?.data) {
    if ('roles' in json.data) { console.log(`NEW CODE LIVE (第${i}次探测)`); process.exit(0) }
    console.log(`第${i}次: 仍是旧代码（permissions 字段）`)
  } else {
    console.log(`第${i}次: 服务不可达或登录失败（可能正在重启容器）`)
  }
  await sleep(25000)
}
console.log('DEPLOY_TIMEOUT')
process.exit(1)
