// @ts-nocheck
/**
 * 远程生产库（122.51.117.18:23303 admin_project）share 表全景扫描：
 * 验证「爬取数据不一定是影片」假设 + 圈出 TMDB 错配可疑池
 *
 * 运行（backend/apps/crossPlatformBackend 下）：
 *   npx tsx ../../../.temp/tmdb-rematch/inspect-remote.mts
 */
// .temp 不在 workspace node_modules 解析链上，createRequire 挂到 crossPlatformBackend 解析 mysql2
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'));
const mysql = appRequire('mysql2/promise');

const DSN = { host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' };

(async () => {
  const conn = await mysql.createConnection(DSN);

  // 0. 时区对表（该库 UTC-8，与本地差 16h）
  const [now] = await conn.query('SELECT NOW() AS dbNow, COUNT(*) AS shareTotal FROM share');
  console.log('===== 0. DB NOW / 总量 =====');
  console.log(JSON.stringify(now[0]));

  // 1. 确认列名
  const [cols] = await conn.query('DESCRIBE share');
  console.log('\n===== 1. share 列 =====');
  console.log(cols.map(c => c.Field).join(', '));

  // 2. 基础分布：删除态 / manualMatch / fileTree 有无 / sourceType×source
  const [dist] = await conn.query(`
    SELECT
      COUNT(*) AS total,
      SUM(deletedAt IS NOT NULL) AS deleted,
      SUM(deletedAt IS NULL) AS alive,
      SUM(deletedAt IS NULL AND manualMatch = 1) AS manualLocked,
      SUM(deletedAt IS NULL AND (fileTree IS NULL OR JSON_LENGTH(fileTree) = 0)) AS noFileTree,
      SUM(deletedAt IS NULL AND tmdbMeta IS NULL) AS noTmdbMeta
    FROM share
  `);
  console.log('\n===== 2. 基础分布 =====');
  console.log(JSON.stringify(dist[0], null, 1));

  const [bySource] = await conn.query(`
    SELECT sourceType, source, COUNT(*) c
    FROM share WHERE deletedAt IS NULL
    GROUP BY sourceType, source ORDER BY c DESC LIMIT 20
  `);
  console.log('\n===== 3. sourceType × source =====');
  console.log(JSON.stringify(bySource, null, 1));

  // 4. 分类分布（影视类 vs 非影视类）
  try {
    const [byCat] = await conn.query(`
      SELECT c.id, c.name, COUNT(s.id) c_share
      FROM share s LEFT JOIN category c ON s.categoryId = c.id
      WHERE s.deletedAt IS NULL
      GROUP BY c.id, c.name ORDER BY c_share DESC LIMIT 30
    `);
    console.log('\n===== 4. 分类分布 =====');
    console.log(JSON.stringify(byCat, null, 1));
  } catch (e) {
    console.log('\n===== 4. 分类分布查询失败：', e.message);
  }

  // 5. fileTree 根名 vs title 关系（活记录）
  const [matchStat] = await conn.query(`
    SELECT
      SUM(JSON_EXTRACT(fileTree, '$.tree.name') IS NULL) AS treeNull,
      SUM(LOWER(REGEXP_REPLACE(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')), ''), '[^0-9a-zA-Z\\u4e00-\\u9fa5]', '')) =
          LOWER(REGEXP_REPLACE(title, '[^0-9a-zA-Z\\u4e00-\\u9fa5]', ''))) AS titleEqTree,
      COUNT(*) AS total
    FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL
  `);
  console.log('\n===== 5. title 与 fileTree 根名一致性（归一化后） =====');
  console.log(JSON.stringify(matchStat[0], null, 1));

  // 6. 不一致样本 20 条（人工判断数据形态）
  const [diffSample] = await conn.query(`
    SELECT id, title, searchQuery, platform,
           JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')) AS treeName,
           JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.fileCount')) AS fileCount,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.title')) AS metaTitle,
           JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) AS metaYear,
           manualMatch
    FROM share
    WHERE deletedAt IS NULL AND fileTree IS NOT NULL
      AND LOWER(REGEXP_REPLACE(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')), ''), '[^0-9a-zA-Z\\u4e00-\\u9fa5]', ''))
       <> LOWER(REGEXP_REPLACE(title, '[^0-9a-zA-Z\\u4e00-\\u9fa5]', ''))
    ORDER BY createdAt DESC LIMIT 20
  `);
  console.log('\n===== 6. title ≠ fileTree 根名 样本（20 条） =====');
  console.log(JSON.stringify(diffSample, null, 1));

  // 7. 随机 fileTree 根名样本 30 条（看数据形态：是不是影片）
  const [treeSample] = await conn.query(`
    SELECT id, title, platform,
           JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')) AS treeName,
           JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.fileCount')) AS fileCount,
           CAST(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.totalSize')) AS UNSIGNED) AS totalSize
    FROM share
    WHERE deletedAt IS NULL AND fileTree IS NOT NULL
    ORDER BY RAND() LIMIT 30
  `);
  console.log('\n===== 7. 随机 fileTree 样本（30 条，看形态） =====');
  console.log(JSON.stringify(treeSample, null, 1));

  await conn.end();
})().catch(e => { console.error('❌', e.message); process.exit(1); });
