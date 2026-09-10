import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });

// "归来"案例：链接空或错
const [guilai] = await conn.query(
  `SELECT id, title, url, platform, searchQuery, source, linkStatus, JSON_EXTRACT(tmdbMeta, '$.title') tmdbTitle FROM share
   WHERE deletedAt IS NULL AND (title LIKE '%归来%' OR searchQuery LIKE '%归来%') LIMIT 20`);
console.log('=== 归来 ==='); console.log(JSON.stringify(guilai, null, 1));

// 多影片分享（一个链接 title 与 search 差异大且 fileTree 有多个一级目录）
const [multi] = await conn.query(
  `SELECT id, title, searchQuery, platform, JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) kids FROM share
   WHERE deletedAt IS NULL AND sourceType='crawl' AND fileTree IS NOT NULL
     AND JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) > 3 LIMIT 10`);
console.log('=== multi-film shares ==='); console.log(JSON.stringify(multi, null, 1));
await conn.end();
