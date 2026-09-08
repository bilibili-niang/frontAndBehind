const mysql = require('mysql2/promise');
(async()=>{
  const conn = await mysql.createConnection({host:'122.51.117.18',port:23303,user:'root',password:'mysql_azHdJz',database:'admin_project'});

  // 1. 总数（包含软删除）
  const [all] = await conn.execute('SELECT COUNT(*) as cnt FROM share');
  console.log('Share total (incl soft-deleted):', all[0].cnt);

  // 2. 未删除
  const [active] = await conn.execute('SELECT COUNT(*) as cnt FROM share WHERE deletedAt IS NULL');
  console.log('Share active (deletedAt IS NULL):', active[0].cnt);

  // 3. crawl 类型
  const [crawl] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl' AND deletedAt IS NULL");
  console.log('Share crawl (active):', crawl[0].cnt);

  // 4. 最近创建的记录（不管 sourceType）
  const [recent] = await conn.execute('SELECT id,title,sourceType,urlHash,deletedAt,createdAt FROM share ORDER BY createdAt DESC LIMIT 5');
  console.log('Recent 5:', JSON.stringify(recent, null, 2));

  // 5. 最近的 crawl 记录
  const [recentCrawl] = await conn.execute("SELECT id,title,url,platform,urlHash,taskId,createdAt FROM share WHERE sourceType='crawl' ORDER BY createdAt DESC LIMIT 5");
  console.log('Recent crawl:', JSON.stringify(recentCrawl, null, 2));

  // 6. 检查最近的 task
  const [tasks] = await conn.execute('SELECT id,status,mode,totalKeywords,processedKeywords,successCount,failCount,panLinkCount,importedCount,duplicateCount,createdAt FROM pan_crawl_task ORDER BY createdAt DESC LIMIT 3');
  console.log('Recent tasks:', JSON.stringify(tasks, null, 2));

  await conn.end();
})().catch(e=>console.error('DB Error:', e.message));
