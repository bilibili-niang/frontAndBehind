/**
 * 只读比对：seq.models 的 rawAttributes 与本地库真实列（含类型差异）
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/db-migration-audit/compare-models.mts
 * 输出 JSON 到 stdout；不写库。
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })

const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any

function normalizeDbType(raw: string): { base: string; length?: number } {
  const m = /^([a-z]+)(?:\(([^)]+)\))?/i.exec(raw || '')
  if (!m) return { base: raw }
  const base = m[1].toLowerCase()
  const arg = m[2]
  const length = arg && /^\d+$/.test(arg) ? Number(arg) : undefined
  return { base, length }
}

function expectedType(attr: any): { base: string; length?: number } | null {
  const type = attr?.type
  if (!type) return null
  const key = String(type.key || '').toUpperCase()
  const length = type.options?.length ?? type._length
  switch (key) {
    case 'STRING': return { base: 'varchar', length: typeof length === 'number' ? length : undefined }
    case 'CHAR': return { base: 'char', length: typeof length === 'number' ? length : undefined }
    case 'TEXT':
    case 'TINYTEXT':
    case 'MEDIUMTEXT':
    case 'LONGTEXT': return { base: 'text' }
    case 'INTEGER': return { base: 'int' }
    case 'TINYINT': return { base: 'tinyint' }
    case 'SMALLINT': return { base: 'smallint' }
    case 'BIGINT': return { base: 'bigint' }
    case 'DATE': return { base: 'datetime' }
    case 'DATEONLY': return { base: 'date' }
    case 'JSON': return { base: 'json' }
    case 'BOOLEAN': return { base: 'tinyint' }
    case 'DECIMAL': return { base: 'decimal' }
    case 'FLOAT': return { base: 'float' }
    case 'DOUBLE': return { base: 'double' }
    case 'BLOB': return { base: 'blob' }
    default: return { base: key.toLowerCase() }
  }
}

function sameType(expected: { base: string; length?: number }, actual: { base: string; length?: number }): boolean {
  if (expected.base !== actual.base) return false
  if (expected.base === 'varchar' || expected.base === 'char') {
    // 模型未声明长度时不苛求；声明了才比长度
    return expected.length === undefined || expected.length === actual.length
  }
  return true
}

async function main() {
  const report: Record<string, unknown> = {}
  for (const [modelName, model] of Object.entries(seq.models) as Array<[string, any]>) {
    const tableName = model.getTableName?.()
    if (typeof tableName !== 'string') continue
    const desc: Record<string, any> | null = await seq.getQueryInterface().describeTable(tableName).catch(() => null)
    if (!desc) {
      report[tableName] = { missingTable: true }
      continue
    }
    const missing: string[] = []
    const typeMismatch: Array<{ column: string; expected: string; actual: string }> = []
    for (const [colName, attr] of Object.entries(model.rawAttributes) as Array<[string, any]>) {
      if (!desc[colName]) {
        missing.push(colName)
        continue
      }
      const expected = expectedType(attr)
      if (!expected) continue
      const actual = normalizeDbType(String(desc[colName].type || ''))
      if (!sameType(expected, actual)) {
        typeMismatch.push({
          column: colName,
          expected: expected.length ? `${expected.base}(${expected.length})` : expected.base,
          actual: String(desc[colName].type || '')
        })
      }
    }
    if (missing.length || typeMismatch.length) {
      report[tableName] = { model: modelName, missing, typeMismatch }
    }
  }
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  await seq.close()
}

main().catch(async err => {
  process.stderr.write(`比对失败: ${err instanceof Error ? err.stack : String(err)}\n`)
  await seq.close().catch(() => undefined)
  process.exit(1)
})
