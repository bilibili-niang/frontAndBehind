// 直接 fetch 百度分享页（模拟 panLinkChecker 的 verify 逻辑）看返回文案里有没有真实分享名
import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const undici = require('undici');
const url = 'https://pan.baidu.com/s/19pWug2OuMmD33wg8GidcGg';
const res = await undici.request(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' }, maxRedirections: 3 });
const body = await res.body.text();
console.log('status:', res.statusCode);
console.log('has 提取码:', body.includes('输入提取码'));
// 找分享名
for (const pat of ['serverfilename', '"shareid"', 'dkey', 'shareAppendInfo', 'fileList', '"title"']) {
  const i = body.indexOf(pat);
  if (i >= 0) console.log(pat, '=>', body.slice(i, i + 120).replace(/\s+/g, ' '));
}
console.log('len:', body.length);
