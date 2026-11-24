import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }

// 直接 import 后端探测链（tsx 按 app tsconfig 解析 @/ 别名）
import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index.ts'
import { buildFileTreeColumn } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.ts'

function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return env
}
const env = parseEnv(path.join(appDir, '.env'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const rows = (await c.query("SELECT id, title, url, extractCode, platform FROM share WHERE deletedAt IS NULL AND (hasTree = 0 OR fileTree IS NULL) AND platform = 'QUARK' LIMIT 2"))[0] as any[]
  for (const row of rows) {
    console.log('探测:', row.id, row.title.slice(0, 40), row.url.slice(0, 60))
    const result = await probeShare(row.url, { extractCode: row.extractCode, fetchTree: true })
    console.log('  → linkStatus=' + result.linkStatus, 'reason=' + result.reason.slice(0, 80), 'tree=' + (result.tree ? '有' : '无'), 'fileCount=' + result.fileCount, 'totalSize=' + result.totalSize, 'truncated=' + result.truncated, result.elapsedMs + 'ms')
    const col = buildFileTreeColumn(result)
    console.log('  → fileTree 列:', col ? 'version=' + col.version + ' probedAt=' + col.probedAt : 'null（不写）')
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
