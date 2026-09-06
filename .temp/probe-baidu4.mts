// verify 成功 → BDCLND cookie → 分享页里就有 serverfilename / file_list
const surl = '9pWug2OuMmD33wg8GidcGg';
const UA = 'Mozilla/5.0 Chrome/120';
const vres = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: 'https://pan.baidu.com/s/1' + surl },
  body: 'pwd=6666'
});
const vj = await vres.json();
if (vj.errno !== 0) { console.log('verify fail', vj); process.exit(1); }
const pageRes = await fetch(`https://pan.baidu.com/s/1${surl}`, {
  headers: { 'user-agent': UA, cookie: `BDCLND=${vj.randsk}` }, redirect: 'follow' });
const page = await pageRes.text();
console.log('page status:', pageRes.status, 'len:', page.length);
for (const pat of ['serverfilename', 'share_title', '"file_list"', '<title>']) {
  const i = page.indexOf(pat);
  if (i >= 0) console.log(pat, '=>', page.slice(i, i + 200).replace(/\s+/g, ' '));
}
