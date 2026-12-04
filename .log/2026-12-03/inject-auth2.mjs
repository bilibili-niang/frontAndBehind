// 从线上标签复制登录态到本地标签（不打印 token 内容）
const SRC = process.argv[2]
const DST = process.argv[3]
const KEYS = ['Blade-Auth', 'USER_INFO', 'locale']
const PROXY = 'http://localhost:3456'

async function evalIn(target, code) {
  const r = await fetch(`${PROXY}/eval?target=${target}`, { method: 'POST', body: code })
  return r.json()
}

for (const key of KEYS) {
  const res = await evalIn(SRC, `localStorage.getItem(${JSON.stringify(key)})`)
  const v = res.value
  if (v == null) { console.log('skip', key); continue }
  const code = `localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(v)});'ok'`
  await evalIn(DST, code)
  console.log('injected', key)
}
