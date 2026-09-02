const mysql = require('mysql2/promise');
(async()=>{
  const conn = await mysql.createConnection({host:'122.51.117.18',port:23303,user:'root',password:process.env.DATABASE_PASSWORD||'',database:'admin_project'});
  const [rows] = await conn.execute('SELECT COUNT(*) as cnt FROM share');
  console.log('Share total:', rows[0].cnt);
  const [crawl] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl'");
  console.log('Share crawl:', crawl[0].cnt);
  const [latest] = await conn.execute('SELECT id,title,sourceType,platform,createdAt FROM share ORDER BY createdAt DESC LIMIT 5');
  console.log('Latest 5:', JSON.stringify(latest, null, 2));
  // 检查 Share 表结构
  const [cols] = await conn.execute("SHOW COLUMNS FROM share");
  console.log('Share columns:', cols.map(c => c.Field).join(', '));
  await conn.end();
})().catch(e=>console.error('DB Error:', e.message));
