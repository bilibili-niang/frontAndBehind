// 一战再战带提取码（库里有 extractCode 吗）→ 完整链路
import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
const [rows] = await conn.query(`SELECT id,title,url,extractCode FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND sourceType='crawl' AND linkStatus=1 LIMIT 8`);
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
  const names = [...new Set([...page.matchAll(/"serverfilename":"([^"]+)"/g)].map(m => m[1]))];
  return { title, names: names.slice(0, 5) };
}
for (const r of rows) {
  const surl = r.url.split('/s/1')[1]?.split('?')[0];
  if (!surl) { console.log(r.title, 'bad url'); continue; }
  const out = await probe(surl, r.extractCode);
  console.log(r.title, '|', JSON.stringify(out));
  await new Promise(res => setTimeout(res, 800));
}
await conn.end();
