// 重放：把新代码失败的 verify 请求**原样**重放（同 cookie 同参数），再逐项删减
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const ck = 'csrfToken=b9GtzOgFRO8tO30msOsdy_T5; BAIDUID=9BEF160D585F643F2EC6C571836A2777:FG=1; BAIDUID_BFESS=9BEF160D585F643F2EC6C571836A2777:FG=1'

const variants = [
  ['R1 原样(全参数+charset+body带vcode)', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`, 'application/x-www-form-urlencoded; charset=UTF-8', `pwd=${code}&vcode=&vcode_str=`],
  ['R2 只去掉URL额外参数        ', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, 'application/x-www-form-urlencoded; charset=UTF-8', `pwd=${code}&vcode=&vcode_str=`],
  ['R3 R2且content-type去charset', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, 'application/x-www-form-urlencoded', `pwd=${code}&vcode=&vcode_str=`],
  ['R4 R3且body去掉vcode        ', `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, 'application/x-www-form-urlencoded', `pwd=${code}`],
]
for (const [name, u, ct, body] of variants) {
  const v = await fetch(u, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': ct, referer: `https://pan.baidu.com/share/init?surl=${surl}`, cookie: ck },
    body,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log(`${name}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : ''}`)
  await new Promise(r => setTimeout(r, 2500))
}
