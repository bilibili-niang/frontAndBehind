/**
 * fileTree JSON 判定生成列 DDL（2026-10-04 第二轮极致优化，additive 可回滚）
 *
 * 依据：hasTree/fileCount/totalSize 三处 JSON_EXTRACT 均为全列解析（fileTree 总量 ~90MB），
 * 是 landing/平台条冷构建、C 端 hasTree 过滤、codeStatus 筛选的共同地板。
 *
 * 变更：
 *   1. ADD COLUMN hasTree TINYINT(1) GENERATED STORED —— fileTree.tree 双判（SQL NULL 与
 *      JSON null 都算无树，与原点键查询 json_unquote != 'null' 语义一致）
 *   2. ADD COLUMN treeFileCount INT / treeTotalSize BIGINT GENERATED STORED —— 缺键为 NULL
 *   3. ADD INDEX idx_share_sourceType_status_hasTree_createdAt_id —— C 端公开列表
 *      (sourceType+status+hasTree+排序) 全索引覆盖
 *
 * ⚠️ 生成列不进 Sequelize 模型（sync({alter:true}) 对未登记列不删除——recoveryPages 存活实证；
 *    若登记为普通列，alter 会把 STORED GENERATED 改写掉导致失步）——查询侧一律 literal 引用。
 * 回滚：ALTER TABLE share DROP INDEX idx_share_sourceType_status_hasTree_createdAt_id,
 *       DROP COLUMN hasTree, DROP COLUMN treeFileCount, DROP COLUMN treeTotalSize;
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/db-cleanup/ddl-generated.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  console.log('执行生成列 DDL（20k 行逐行计算表达式，预计 10-30s）...')
  const t0 = Date.now()
  await conn.query(`ALTER TABLE share
    ADD COLUMN hasTree TINYINT(1) AS (
      CASE WHEN fileTree IS NULL THEN 0
           WHEN JSON_EXTRACT(fileTree, '$.tree') IS NULL THEN 0
           WHEN IFNULL(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree')), 'null') = 'null' THEN 0
           ELSE 1 END
    ) STORED,
    ADD COLUMN treeFileCount INT AS (JSON_VALUE(fileTree, '$.fileCount' RETURNING SIGNED NULL ON ERROR)) STORED,
    ADD COLUMN treeTotalSize BIGINT AS (JSON_VALUE(fileTree, '$.totalSize' RETURNING SIGNED NULL ON ERROR)) STORED,
    ADD INDEX idx_share_sourceType_status_hasTree_createdAt_id
      (sourceType, status, hasTree, createdAt DESC, id ASC)`)
  console.log(`DDL 完成，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`)

  const [v] = await conn.query(`SELECT
    (SELECT COUNT(*) FROM share WHERE hasTree = 1) hasTree1,
    (SELECT COUNT(*) FROM share WHERE hasTree = 0) hasTree0,
    (SELECT COUNT(*) FROM share WHERE treeFileCount IS NOT NULL) withFc,
    (SELECT COUNT(*) FROM share WHERE treeTotalSize IS NOT NULL) withTs`)
  console.log('核验:', JSON.stringify(v))
  const [idx] = await conn.query(`SELECT DISTINCT INDEX_NAME FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='share' AND INDEX_NAME LIKE '%hasTree%'`)
  console.log('索引:', idx.map((r: any) => Object.values(r)[0]).join(', '))
  await conn.end()
}

void main()
