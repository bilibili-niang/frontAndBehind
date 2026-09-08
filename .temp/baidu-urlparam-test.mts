// 单变量终审：verify URL 的额外 query 参数是否是 errno=2 触发源
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'

const variants = [
  ['A 无额外参数(裸)', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`],
  ['B 带全参数(新代码)', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`],
]
for (const [name, u] of variants) {
  const v = await fetch(u, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
    body: `pwd=${code}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log(`${name}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : JSON.stringify(v).slice(0, 60)}`)
  await new Promise(r => setTimeout(r, 2500))
}
