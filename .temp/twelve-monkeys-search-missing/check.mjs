// 十二猴子 C 端搜索不到排查脚本（2026-10-23，台账见同目录 readme.md）
// 只读查询，不写库。DB 连接取 backend/apps/crossPlatformBackend/.env.development（生产库）。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json');
const mysql = require('mysql2/promise');

const envText = readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf8');
const env = Object.fromEntries(
  envText.split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.DATABASE_USER || env.USERNAME || 'root',
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  charset: 'utf8mb4',
});
console.log(`connected: ${env.DATABASE_HOST}:${env.DATABASE_PORT}/${env.DATABASE_NAME}`);

const kw = '十二猴子';
const like = `%${kw}%`;

// 1. share 行（公开口径关键字段全览）
const [shares] = await conn.query(
  `SELECT id, title, platform, status, sourceType, linkStatus, hasTree, treeFileCount, treeTotalSize,
          metaMatchStatus, viewCount,
          (fileTree IS NULL) AS fileTreeSqlNull,
          JSON_EXTRACT(fileTree, '$.nodes') IS NULL AS nodesJsonNull,
          createdAt, updatedAt
   FROM share WHERE title LIKE ?`,
  [like]
);
console.log(`\n== [1] share rows title LIKE '%${kw}%' : ${shares.length} ==`);
for (const s of shares) console.log(JSON.stringify(s, null, 2));

const shareIds = shares.map((s) => String(s.id));

// 2. 这些 share 的 item 边
let edges = [];
if (shareIds.length) {
  const [rows] = await conn.query(
    'SELECT id, itemId, shareId, status, evidence, createdAt, updatedAt FROM share_item_map WHERE shareId IN (?)',
    [shareIds]
  );
  edges = rows;
}
console.log(`\n== [2] share_item_map edges for those shares : ${edges.length} ==`);
for (const e of edges) console.log(JSON.stringify(e));

// 3. 边指向的条目
const itemIds = [...new Set(edges.map((e) => String(e.itemId)))];
let edgeItems = [];
if (itemIds.length) {
  const [rows] = await conn.query(
    'SELECT id, title, originalTitle, groupKey, externalId, seasonNumber, kind, status, voteAverage, createdAt, updatedAt FROM share_item WHERE id IN (?)',
    [itemIds]
  );
  edgeItems = rows;
}
console.log(`\n== [3] share_item rows linked from those shares : ${edgeItems.length} ==`);
for (const it of edgeItems) console.log(JSON.stringify(it));

// 4. 条目表按标题命中（中文/英文原名两种）
const [itemsByTitle] = await conn.query(
  `SELECT id, title, originalTitle, groupKey, externalId, seasonNumber, kind, status, createdAt, updatedAt
   FROM share_item
   WHERE title LIKE ? OR originalTitle LIKE ? OR originalTitle LIKE ? OR title LIKE ?`,
  [like, like, '%12 monkey%', '%12 monkey%']
);
console.log(`\n== [4] share_item matched by title/originalTitle (十二猴子 / 12 monkey) : ${itemsByTitle.length} ==`);
for (const it of itemsByTitle) console.log(JSON.stringify(it));

// 5. 这些条目的边 → 成员 share 摘要
const matchedItemIds = [...new Set(itemsByTitle.map((it) => String(it.id)))];
let memberEdges = [];
if (matchedItemIds.length) {
  const [rows] = await conn.query(
    'SELECT id, itemId, shareId, status, createdAt, updatedAt FROM share_item_map WHERE itemId IN (?)',
    [matchedItemIds]
  );
  memberEdges = rows;
}
console.log(`\n== [5] edges for those items : ${memberEdges.length} ==`);
const memberShareIds = [...new Set(memberEdges.map((e) => String(e.shareId)))];
let memberShares = [];
if (memberShareIds.length) {
  const [rows] = await conn.query(
    'SELECT id, title, platform, status, sourceType, linkStatus, hasTree FROM share WHERE id IN (?)',
    [memberShareIds]
  );
  memberShares = rows;
}
for (const s of memberShares) console.log('member share:', JSON.stringify(s));

// 6. works 聚合快照（当前 C 端搜索真正读的数据）
const [snapRows] = await conn.query(
  "SELECT configKey, configValue, updatedAt FROM cron_config WHERE configKey = 'share:worksAggregateSnapshot'"
);
if (!snapRows.length) {
  console.log('\n== [6] works snapshot: NOT FOUND in cron_config ==');
} else {
  const raw = JSON.parse(snapRows[0].configValue);
  const { gunzipSync } = await import('node:zlib');
  const works = JSON.parse(gunzipSync(Buffer.from(raw.payload, 'base64')).toString('utf8'));
  console.log(`\n== [6] works snapshot: builtAt=${new Date(raw.builtAt).toISOString()} works=${works.length} ==`);
  const hits = works.filter((w) => {
    const items = w.items || [];
    return items.some((it) =>
      String(it.title || '').includes(kw) ||
      String(it.originalTitle || '').toLowerCase().includes('12 monkey') ||
      String(it.originalTitle || '').includes(kw)
    );
  });
  console.log(`works in snapshot matching 十二猴子/12monkey: ${hits.length}`);
  for (const w of hits) {
    console.log(JSON.stringify({
      workKey: w.workKey,
      repTitle: w.rep?.title,
      repYear: w.rep?.year,
      itemCount: w.items?.length,
      itemTitles: w.items?.map((it) => `${it.title}(${it.seasonNumber ?? 'movie'})`),
      memberIds: w.members?.map((m) => m.id),
      memberTitles: w.members?.map((m) => `${m.title}|${m.platform}`),
    }, null, 2));
  }
  // 图1那条阿里云盘 share 是否在快照任何 work 的 members 里
  if (shareIds.length) {
    const owner = works.filter((w) => (w.members || []).some((m) => shareIds.includes(String(m.id))));
    console.log(`图1 share(${shareIds.join(',')}) 出现在快照 works 的成员中: ${owner.length} 部 →`, owner.map((w) => w.workKey));
  }
}

await conn.end();
console.log('\ndone.');
