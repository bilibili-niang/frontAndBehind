import { createRequire } from 'node:module';
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
const [cols] = await conn.query(`SHOW COLUMNS FROM share`);
console.log(cols.map((c: any) => c.Field).join(', '));
await conn.end();
