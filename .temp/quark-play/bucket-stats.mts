import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()

// fileTree 形态分桶（活链夸克）
const [buckets] = await db.query(`
  SELECT
    CASE
      WHEN fileTree IS NULL THEN 'A.NULL'
      WHEN JSON_TYPE(fileTree) = 'NULL' THEN 'B.JSON-null'
      WHEN JSON_TYPE(fileTree) = 'OBJECT' AND JSON_LENGTH(fileTree) = 0 THEN 'C.空对象{}'
      WHEN fileTree LIKE '%"fid"%' THEN 'D.有树含fid'
      ELSE 'E.有树无fid'
    END AS bucket,
    COUNT(*) AS n
  FROM share
  WHERE platform='QUARK' AND deletedAt IS NULL AND linkStatus IN (1,0)
  GROUP BY bucket ORDER BY bucket`)

for (const b of buckets) console.log(b.bucket.padEnd(14), '=', b.n)

// E 桶（有树无 fid）的样例 fileTree 头部
const [samples] = await db.query(`
  SELECT title, LEFT(JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$')), 100) AS head
  FROM share
  WHERE platform='QUARK' AND deletedAt IS NULL AND linkStatus IN (1,0)
    AND fileTree IS NOT NULL AND JSON_TYPE(fileTree) <> 'NULL'
    AND JSON_LENGTH(fileTree) <> 0 AND fileTree NOT LIKE '%"fid"%'
  LIMIT 3`)
console.log('--- E 桶样例（树文本头）---')
for (const s of samples) console.log(s.title?.slice(0, 20), '|', s.head)

// C 桶（空对象）样例
const [cSamples] = await db.query(`
  SELECT title FROM share
  WHERE platform='QUARK' AND deletedAt IS NULL AND linkStatus IN (1,0)
    AND JSON_TYPE(fileTree) = 'OBJECT' AND JSON_LENGTH(fileTree) = 0
  LIMIT 3`)
console.log('--- C 桶样例 ---')
for (const s of cSamples) console.log(' ', s.title?.slice(0, 30))

await db.close()
process.exit(0)
