/**
 * 全库表/字段审计（2026-10-04，只读）：
 * seq.models（initDatabase sync 的登记源）× information_schema 实际结构 双向 diff——
 * ① 孤儿表：库里有、模型没登记（sync 差集 DROP 的安全阀会拦非空表 → 长期残留）
 * ② 悬空列：表里有、模型已删（退役功能残留，如 share.categoryId）
 * ③ 表规模排序 + 每表列清单，供人工判读冗余
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/db-audit/audit.mts > audit-out.txt
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
process.env.NODE_ENV = 'development'
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { default: seq } = await import('../../backend/apps/crossPlatformBackend/src/config/db')
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })

  // ① 库内全部表：行数（估值）+ 大小
  const [tables] = await conn.query(`
    SELECT table_name AS name, table_rows AS rowsEst,
           ROUND(data_length/1024/1024, 1) AS dataMb, ROUND(index_length/1024/1024, 1) AS idxMb
    FROM information_schema.tables
    WHERE table_schema = ? ORDER BY (data_length + index_length) DESC`, [process.env.DATABASE_NAME])
  const dbTables = (tables as any[]).map(t => String(t.name))
  const dbTablesLower = new Map(dbTables.map(t => [t.toLowerCase(), t]))

  // ② 模型登记清单
  const modelNames = Object.keys(seq.models)
  const modelTables = modelNames.map(n => seq.models[n].getTableName().toString().replace(/`/g, ''))

  console.log('==== ① 孤儿表（库里有、模型未登记；非空表被 sync 安全阀保护不会删） ====')
  const orphans = dbTables.filter(t => !modelTables.some(m => m.toLowerCase() === t.toLowerCase()))
  const rowOf = new Map((tables as any[]).map(t => [String(t.name), t]))
  for (const t of orphans) {
    const info = rowOf.get(t)!
    console.log(`  ${t}  ~${info.rowsEst}行  ${info.dataMb}MB`)
  }
  if (!orphans.length) console.log('  （无）')

  console.log('\n==== ② 模型登记但库缺表（sync 会建，正常应为空） ====')
  const missing = modelTables.filter(t => !dbTablesLower.has(t.toLowerCase()))
  console.log(missing.length ? missing.join(', ') : '  （无）')

  console.log('\n==== ③ 悬空列（表里有、模型已删；退役功能残留嫌疑） ====')
  let danglingTotal = 0
  for (const t of modelTables) {
    const [cols] = await conn.query(`
      SELECT column_name AS c, column_type AS ct FROM information_schema.columns
      WHERE table_schema = ? AND table_name = ?`, [process.env.DATABASE_NAME, t])
    const dbCols = (cols as any[]).map((c: any) => String(c.c))
    const attrs = Object.keys(seq.models[modelNames[modelTables.indexOf(t)]].rawAttributes)
    const dangling = dbCols.filter(c => !attrs.includes(c) && !['createdAt', 'updatedAt', 'deletedAt'].includes(c))
    if (dangling.length) {
      danglingTotal += dangling.length
      const typeOf = Object.fromEntries((cols as any[]).map((c: any) => [String(c.c), String(c.ct)]))
      console.log(`  ${t}: ${dangling.map(d => `${d}(${typeOf[d]})`).join(', ')}`)
    }
  }
  if (!danglingTotal) console.log('  （无）')

  console.log('\n==== ④ 表规模总览（大小降序） ====')
  for (const t of (tables as any[]).slice(0, 40)) {
    console.log(`  ${String(t.name).padEnd(30)} ~${String(t.rowsEst ?? '?').padStart(7)}行  数据${t.dataMb}MB  索引${t.idxMb}MB`)
  }

  console.log('\n==== ⑤ 全部表的列清单（供人工判读） ====')
  for (const t of dbTables) {
    const [cols] = await conn.query(`
      SELECT column_name AS c, column_type AS ct, column_comment AS cm
      FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ordinal_position`,
      [process.env.DATABASE_NAME, t])
    console.log(`\n[${t}]`)
    for (const c of cols as any[]) {
      console.log(`  ${String(c.c).padEnd(28)} ${String(c.ct).padEnd(24)} ${String(c.cm ?? '')}`)
    }
  }

  await conn.end()
  await seq.close()
  console.log('\n审计结束（只读）')
}

void main()
