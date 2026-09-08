// @ts-nocheck
/** 候选池统计 + 导出待修记录（仅活、未手动锁、已有 tmdbMeta） */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'));
const mysql = appRequire('mysql2/promise');

const DSN = { host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' };

(async () => {
  const conn = await mysql.createConnection(DSN);

  const [stats] = await conn.query(`
    SELECT
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND manualMatch = 0 AND tmdbMeta IS NOT NULL) AS pool_total,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND manualMatch = 0 AND tmdbMeta IS NOT NULL AND fileTree IS NOT NULL AND JSON_LENGTH(fileTree) > 0) AS pool_with_tree,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND manualMatch = 0 AND tmdbMeta IS NOT NULL AND fileTree IS NOT NULL AND JSON_LENGTH(fileTree) > 0
        AND LOWER(REGEXP_REPLACE(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')), ''), '[^0-9a-zA-Z\\u4e00-\\u9fa5]', ''))
         <> LOWER(REGEXP_REPLACE(title, '[^0-9a-zA-Z\\u4e00-\\u9fa5]', ''))) AS pool_title_ne_tree,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND manualMatch = 0 AND tmdbMeta IS NOT NULL AND fileTree IS NOT NULL AND JSON_LENGTH(fileTree) > 0
        AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) IS NOT NULL
        AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) <> ''
        AND SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')) FROM '(\\d{4})') IS NOT NULL
        AND SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')), 1, 4) <> SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')) FROM '(\\d{4})')) AS pool_year_mismatch,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND manualMatch = 1) AS manual_locked,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND tmdbMeta IS NULL) AS no_tmdb,
      (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL) AS alive
  `);
  console.log('===== 候选池统计 =====');
  console.log(JSON.stringify(stats[0], null, 2));

  // 导出待修池到 JSON（含 fileTree 与 meta 全量，便于逐条判断）
  const [rows] = await conn.query(`
    SELECT id, title, searchQuery, platform, source, sourceType, status, viewCount,
           createdAt, linkStatus, linkCheckReason,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.tmdbId')) AS metaTmdbId,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.title')) AS metaTitle,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) AS metaOriginalTitle,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) AS metaYear,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.mediaType')) AS metaMediaType,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.releaseDate')) AS metaReleaseDate,
           fileTree
    FROM share
    WHERE deletedAt IS NULL AND manualMatch = 0 AND tmdbMeta IS NOT NULL
    ORDER BY createdAt DESC
  `);
  const out = rows.map(r => ({
    id: r.id, title: r.title, searchQuery: r.searchQuery, platform: r.platform,
    source: r.source, sourceType: r.sourceType, status: r.status,
    createdAt: r.createdAt, linkStatus: r.linkStatus,
    meta: {
      tmdbId: r.metaTmdbId, title: r.metaTitle, originalTitle: r.metaOriginalTitle,
      year: r.metaYear, mediaType: r.metaMediaType, releaseDate: r.metaReleaseDate
    },
    fileTree: typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree
  }));
  fs.writeFileSync(path.join(__dirname, 'pool.json'), JSON.stringify(out, null, 2));
  console.log(`\n===== 导出 pool.json: ${out.length} 条 =====`);

  await conn.end();
})().catch(e => { console.error('❌', e.message); process.exit(1); });
