import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
const [src] = await conn.query(`SELECT source, COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' GROUP BY source`);
console.log('=== by source ==='); console.log(JSON.stringify(src));
const [bad] = await conn.query(
  `SELECT id, title, searchQuery, source, platform FROM share
   WHERE deletedAt IS NULL AND sourceType='crawl' AND searchQuery IS NOT NULL
     AND title <> TRIM(SUBSTRING_INDEX(searchQuery, ' ', 1))
   ORDER BY createdAt DESC LIMIT 20`);
console.log('=== mismatched samples ==='); console.log(JSON.stringify(bad, null, 1));
const [total] = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND searchQuery IS NOT NULL`);
console.log('=== total crawl with searchQuery ===', JSON.stringify(total));
await conn.end();
