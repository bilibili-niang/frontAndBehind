// 原型：百度完整探测（verify→randsk→页面→title+顶层树），验证后再移植进 panShareProber.ts
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0';
async function baiduProbe(url: string, pwd: string | null) {
  const surl = url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1];
  if (!surl) return { fail: 'bad url' };
  let cookie = '';
  if (pwd) {
    const vres = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
      method: 'POST',
      headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: 'https://pan.baidu.com/s/1' + surl },
      body: 'pwd=' + encodeURIComponent(pwd)
    });
    const vj = await vres.json() as any;
    if (vj.errno === -12 || vj.errno === -9) return { fail: '提取码错误 errno=' + vj.errno, invalid: true };
    if (vj.errno !== 0) return { fail: 'errno=' + vj.errno };
    cookie = `BDCLND=${vj.randsk}`;
  }
  const pageRes = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': UA, cookie }, redirect: 'follow' });
  const page = await pageRes.text();
  const title = page.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] || '';
  if (title.includes('请输入提取码')) return { fail: 'need-pwd' };
  if (title.includes('失效') || title.includes('不存在') || title.includes('已删除')) return { fail: 'invalid', title };
  // 清洗 "_免费高速下载|百度网盘-分享无限制" 后缀
  const clean = title.replace(/_免费高速下载\|?百度网盘.*$/, '').trim();
  // 顶层文件列表（page 里有 shareView 数据；先试 serverfilename 全量）
  const names = [...new Set([...page.matchAll(/"serverfilename":"([^"]+)"/g)].map(m => m[1]))];
  const dirs = [...new Set([...page.matchAll(/"serverfilename":"([^"]+)","isdir":(\d+)/g)].map(m => ({ n: m[1], d: m[2] === '1' })))];
  return { title: clean, names: names.slice(0, 6), dirs: dirs.slice(0, 6) };
}
// 用之前验证过的钢铁森林（码 6666）+ 一战再战（码?）
console.log('钢铁森林:', JSON.stringify(await baiduProbe('https://pan.baidu.com/s/19pWug2OuMmD33wg8GidcGg', '6666')));
console.log('一战再战:', JSON.stringify(await baiduProbe('https://pan.baidu.com/s/1F0ZsrUboeeWicuC1o_JAng', '6666')));
// 继续验证：errno=-9（提取码错误）应判 INVALID；试试无码分享（如疯狂动物城那条码）
console.log('疯狂动物城(无码尝试):', JSON.stringify(await baiduProbe('https://pan.baidu.com/s/1F0ZsrUboeeWicuC1o_JAng', null)));
