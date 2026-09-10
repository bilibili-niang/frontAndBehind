const mysql = require('mysql2/promise');
(async () => {
  const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' });
  const [rows] = await conn.query(
    `SELECT source, COUNT(*) c FROM share WHERE deleted_at IS NULL AND source_type='crawl' GROUP BY source`
  );
  console.log(JSON.stringify(rows));
  const [bad] = await conn.query(
    `SELECT id, title, search_query, source, platform FROM share
     WHERE deleted_at IS NULL AND source_type='crawl' AND search_query IS NOT NULL
       AND title <> TRIM(SUBSTRING_INDEX(search_query, ' ', 1))
     ORDER BY created_at DESC LIMIT 15`
  );
  console.log(JSON.stringify(bad, null, 1));
  await conn.end();
})().catch(e => { console.error(e.message); process.exit(1); });
