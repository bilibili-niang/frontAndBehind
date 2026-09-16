// P4-5.5 回填脚本（本地一次性）：share.tmdbMeta.collectionId → share_film.collectionId
// 语义（.docs/09-16/P4TMDBMetadata退役与collection语义修订.md §5.5）：
//   按 (tmdbId, mediaType) 匹配 share 行的 collectionId，扩展到该影片的所有行（含 tv 季行继承）
// 用法：node backfill-collection.js
const mysql = require('R:/frontAndBehind/backend/node_modules/mysql2/promise')

async function main() {
  const c = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project', multipleStatements: true })
  console.log('连接本地库 admin_project')

  // 1. 一条 UPDATE 关联子查询：film ← share 主绑定的 collectionId（同 tid+mediaType 取任一非空值）
  const [r1] = await c.query(`
    UPDATE share_film f
    JOIN (
      SELECT
        CAST(tmdbMeta->>'$.tmdbId' AS SIGNED) tid,
        tmdbMeta->>'$.mediaType' mt,
        MIN(CAST(tmdbMeta->>'$.collectionId' AS SIGNED)) cid,
        MIN(tmdbMeta->>'$.collectionName') cname
      FROM share
      WHERE tmdbMeta IS NOT NULL
        AND tmdbMeta->>'$.collectionId' IS NOT NULL
        AND tmdbMeta->>'$.collectionId' <> 'null'
        AND CAST(tmdbMeta->>'$.tmdbId' AS SIGNED) > 0
      GROUP BY tid, mt
    ) src ON src.tid = f.tmdbId AND src.mt = f.mediaType
    SET f.collectionId = src.cid, f.collectionName = src.cname
    WHERE f.collectionId IS NULL`)
  console.log('回填 share_film.collectionId 行数:', r1.affectedRows)

  // 2. 季行继承：同 (tmdbId, mediaType) 的季行从主行继承（主行 season=0）
  const [r2] = await c.query(`
    UPDATE share_film child
    JOIN share_film parent
      ON parent.tmdbId = child.tmdbId
      AND parent.mediaType = child.mediaType
      AND parent.seasonNumber = 0
      AND parent.collectionId IS NOT NULL
    SET child.collectionId = parent.collectionId, child.collectionName = parent.collectionName
    WHERE child.collectionId IS NULL`)
  console.log('季行继承 collectionId 行数:', r2.affectedRows)

  // 3. 对账统计
  const [[{ total, filled }]] = await c.query(`SELECT COUNT(*) total, SUM(collectionId IS NOT NULL) filled FROM share_film WHERE tmdbId > 0`)
  console.log(`TMDB 影片行: ${total}，已有 collectionId: ${filled}（${((filled / total) * 100).toFixed(1)}%）`)

  await c.end()
  console.log('✅ 回填完成')
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
