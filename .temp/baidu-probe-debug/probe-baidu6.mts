// 全链路验证：verify(randsk) → 带 BDCLND 抓页 → serverfilename / file_list 提取 + 顶层树
const surl = 'F0ZsrUboeeWicuC1o_JAng'.slice(1); // 1F0Z... 去掉前导1 => F0ZsrUboeeWicuC1o_JAng
const UA = 'Mozilla/5.0 Chrome/120';
async function probe(surl: string, pwd: string | null) {
  let cookie = '';
  if (pwd) {
    const vres = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
      method: 'POST',
      headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: 'https://pan.baidu.com/s/1' + surl },
      body: 'pwd=' + encodeURIComponent(pwd)
    });
    const vj = await vres.json() as any;
    if (vj.errno !== 0) return { fail: 'verify errno=' + vj.errno };
    cookie = `BDCLND=${vj.randsk}`;
  }
  const pageRes = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': UA, cookie }, redirect: 'follow' });
  const page = await pageRes.text();
  const title = page.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] || null;
  // serverfilename 列表（可能多个：多文件分享）
  const names = [...page.matchAll(/"serverfilename":"([^"]+)"/g)].map(m => m[1]);
  // file_list JSON（更完整：含 isdir）
  const fl = page.match(/"file_list":\s*(\[\{.*?\}\])/s);
  let tree: any = null;
  if (fl) { try { tree = JSON.parse(fl[1].replace(/&quot;/g, '"')).map((f: any) => ({ name: f.server_filename, isdir: f.isdir })); } catch {} }
  return { title, names: [...new Set(names)], tree };
}
// 一战再战（有提取码吗？）先试无码
console.log(JSON.stringify(await probe('F0ZsrUboeeWicuC1o_JAng', null), null, 1).slice(0, 500));
