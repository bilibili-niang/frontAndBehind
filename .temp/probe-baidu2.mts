// 用 node 内置 fetch 直接探百度分享页
const url = 'https://pan.baidu.com/s/19pWug2OuMmD33wg8GidcGg';
const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' }, redirect: 'follow' });
const body = await res.text();
console.log('status:', res.status);
console.log('has 提取码:', body.includes('输入提取码'));
for (const pat of ['serverfilename', '"shareid"', 'dkey', 'shareAppendInfo', 'fileList', '<title>', 'share_title']) {
  const i = body.indexOf(pat);
  if (i >= 0) console.log(pat, '=>', body.slice(i, i + 150).replace(/\s+/g, ' '));
}
console.log('len:', body.length);
