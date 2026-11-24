import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }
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
const APPLY = process.argv.includes('--apply')
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const rows = await q("SELECT id, title, url, platform, linkStatus, linkCheckReason, extractCode FROM share WHERE deletedAt IS NULL AND (hasTree = 0 OR fileTree IS NULL)") as any[]
  const verdicts: any = { delete_invalid: [], delete_aliyunEmpty: [], keep_valid: [], keep_error: [], keep_unchecked: [] }
  for (const r of rows) {
    const reason = String(r.linkCheckReason || '')
    // 收紧后的规则：只有平台明确判定失效（linkStatus=2）才删；
    // 阿里"列目录空"在 429 频控 + 0 建树背景下判定不可靠，保留并单列复核
    if (Number(r.linkStatus) === 2) verdicts.delete_invalid.push(r)
    else if (r.platform === 'ALIYUN' && /列目录返回空/.test(reason)) verdicts.keep_valid.push(r)
    else if (Number(r.linkStatus) === 1) verdicts.keep_valid.push(r)
    else if (Number(r.linkStatus) === 3) verdicts.keep_error.push(r)
    else verdicts.keep_unchecked.push(r)
  }
  const summary: any = {}
  for (const k of Object.keys(verdicts)) summary[k] = verdicts[k].length
  console.log('判定汇总:', JSON.stringify(summary))
  const report = {
    generatedAt: new Date().toISOString(),
    summary,
    delete_invalid: verdicts.delete_invalid.map((r: any) => ({ id: r.id, platform: r.platform, title: r.title, reason: r.linkCheckReason })),
    delete_aliyunEmpty: verdicts.delete_aliyunEmpty.map((r: any) => ({ id: r.id, title: r.title })),
  }
  writeFileSync(path.join(scriptDir, 'deletion-report.json'), JSON.stringify(report, null, 2))
  console.log('报告已写 deletion-report.json')
  const toDelete = [...verdicts.delete_invalid, ...verdicts.delete_aliyunEmpty]
  if (APPLY && toDelete.length) {
    const ids = toDelete.map((r: any) => r.id)
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500)
      const ph = chunk.map(() => '?').join(',')
      await q('UPDATE share SET deletedAt = NOW(), updatedAt = NOW() WHERE id IN (' + ph + ')', chunk)
    }
    console.log('已标记 deletedAt:', ids.length, '条（软删，可恢复）')
  } else {
    console.log('预览模式（加 --apply 执行软删）')
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
