// 用 shareid 调百度 setpwd 接口（提取码验证），成功后 shorturl info 里有 share 名
// 简化：POST share/list 接口不行（需 cookie）。试试 init?surl 页面里 shorturl 数据
const url = 'https://pan.baidu.com/share/init?surl=9pWug2OuMmD33wg8GidcGg';
const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/120' }, redirect: 'follow' });
const body = await res.text();
// 找 pwd 验证接口上下文，看有没有后续接口提示（local.js 里通常有）
const m = body.match(/verifypwd|setpwd|shorturl/gi);
console.log('hits:', m && m.slice(0, 5));
// 试直接调 verify 接口（无 cookie 常见也通）
const vres = await fetch('https://pan.baidu.com/share/verify?surl=9pWug2OuMmD33wg8GidcGg&t=' + Date.now(), {
  method: 'POST',
  headers: { 'user-agent': 'Mozilla/5.0 Chrome/120', 'content-type': 'application/x-www-form-urlencoded', referer: url },
  body: 'pwd=6666'
});
const vjson = await vres.text();
console.log('verify:', vjson.slice(0, 300));
