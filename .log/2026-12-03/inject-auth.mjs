const SRC = '3976B85D7188873C1143FFBFB2AEA06B' // 线上已登录 tab
const DST = 'E7D93F7AD90E037A8D77C233E26DBFA2' // 本地自测 tab

const evalJs = async (target, code) => {
  const r = await fetch(`http://127.0.0.1:3456/eval?target=${target}`, { method: 'POST', body: code })
  return r.json()
}

const keys = ['Blade-Auth', 'USER_INFO', 'locale']
const injected = []
for (const key of keys) {
  const { value } = await evalJs(SRC, `localStorage.getItem(${JSON.stringify(key)})`)
  if (value) {
    await evalJs(DST, `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)}); 'ok'`)
    injected.push(key)
  }
}
console.log('injected:', injected.join(', ') || 'none')
