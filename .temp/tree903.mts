import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
// 903c 记录 + 同链接去重后的兄弟 + 树实例
const [rows] = await conn.query(
  `SELECT id, title, url, platform, searchQuery, source, JSON_EXTRACT(tmdbMeta,'$.title') t, LEFT(IFNULL(fileTree,''),600) ft FROM share
   WHERE deletedAt IS NULL AND (id='903c6915a94848eba4f0ba6fad396ace' OR url LIKE '%19pWug2OuMmD33wg8GidcGg%')`);
console.log(JSON.stringify(rows, null, 1));
// 有 fileTree 的记录数
const [trees] = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND fileTree IS NOT NULL`);
console.log('trees:', JSON.stringify(trees));
const [byPlat] = await conn.query(`SELECT platform, COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' GROUP BY platform`);
console.log('by platform:', JSON.stringify(byPlat));
await conn.end();
