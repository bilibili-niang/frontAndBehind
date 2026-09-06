// 验证：无提取码的公开百度链接（validTexts='百度网盘-分享' 命中的那种）页面标题是否带片名
// 例：取库里任一 BAIDU linkStatus=1 的链接（非 6666 提取码）测 title
import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
const [rows] = await conn.query(`SELECT id,title,url,extractCode FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND sourceType='crawl' AND linkStatus=1 LIMIT 5`);
for (const r of rows) {
  const res = await fetch(r.url, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/120' }, redirect: 'follow' });
  const body = await res.text();
  const t = body.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
  console.log(r.title, '|', r.url, '| title:', t && t[1]);
}
await conn.end();
