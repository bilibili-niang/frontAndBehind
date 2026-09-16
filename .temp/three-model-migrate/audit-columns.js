/**
 * 冗余字段审查辅助：列出 share / share_series / share_film / share_film_map 四表实际列，
 * 并统计关键候选列的 NULL/空值占比（本地库 127.0.0.1）。
 * 用法：node audit-columns.js（只读，不写库）
 */
const mysql = require("R:/frontAndBehind/backend/node_modules/mysql2/promise")

async function main() {
  const c = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    password: "123456",
    database: "admin_project",
  })

  const tables = ["share", "share_series", "share_film", "share_film_map"]
  for (const t of tables) {
    const [cols] = await c.query(`SHOW COLUMNS FROM \`${t}\``)
    console.log(`\n=== ${t} (${cols.length} 列) ===`)
    console.log(cols.map((x) => x.Field).join(", "))
  }

  // 候选冗余列的数据分布
  const probes = [
    ["share", "COUNT(*) AS total, SUM(tmdbMeta IS NULL) AS tmdbMeta_null, SUM(manualMatch=1) AS manualMatch_true, SUM(fileTree IS NULL) AS fileTree_null, SUM(aiReviewResult IS NULL) AS review_null, SUM(JSON_EXTRACT(aiReviewResult,'$.works') IS NOT NULL) AS works_json_rows, SUM(JSON_EXTRACT(tmdbMeta,'$.collectionId') IS NOT NULL) AS meta_has_collection"],
    ["share_film", "COUNT(*) AS total, SUM(collectionId IS NULL) AS collectionId_null, SUM(collectionName IS NULL) AS collectionName_null, SUM(backdropPath IS NULL) AS backdrop_null, SUM(overview IS NULL) AS overview_null, SUM(onlineVersionCount=0) AS zero_versions"],
    ["share_series", "COUNT(*) AS total, SUM(collectionId IS NULL) AS collectionId_null, SUM(status=1) AS offlined"],
  ]
  for (const [t, expr] of probes) {
    const [rows] = await c.query(`SELECT ${expr} FROM \`${t}\``)
    console.log(`\n--- ${t} 数据分布 ---`)
    console.log(JSON.stringify(rows[0]))
  }

  await c.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
