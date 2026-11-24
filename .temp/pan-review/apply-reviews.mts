import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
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
interface Verdict { id: string; status: string; result: Record<string, unknown> }
const verdicts: Verdict[] = [
  { id: '4d1b9ad976c6413a93f2380cafb62fc6', status: 'passed', result: { kind: 'tv', match: '井冈山 (2007)', matchConfidence: 0.95, legal: true, legalConfidence: 1, manualReview: 'lead', note: '37 集 1080P WEB-DL 全集 43.6GB，文件名与剧名一致' } },
  { id: 'f03d066131b54bd086fb6c86f787e841', status: 'passed', result: { kind: 'movie', match: '风林火山 (2025)', matchConfidence: 0.9, legal: true, legalConfidence: 1, manualReview: 'lead', note: '2160p 60帧 25GB 单文件；目录名存在 z 字符混淆（规避审查习惯写法），内容本体为正常影视' } },
  { id: '87d0434e88384866b4c0c330c7e58170', status: 'passed', result: { kind: 'unknown', match: 'unmatched', legal: true, manualReview: 'lead', skipped: 'empty_tree', note: '链接有效但文件清单为空，按引擎 no_tree 语义放行' } },
  { id: 'c93173cfcbb24cbbab92987b7ba10b0d', status: 'passed', result: { kind: 'unknown', match: 'unmatched', legal: true, manualReview: 'lead', skipped: 'empty_tree', note: '链接有效但文件清单为空，按引擎 no_tree 语义放行' } },
  { id: '29a033c4ce35411b857473f27b16bf68', status: 'passed', result: { kind: 'unknown', match: 'unmatched', legal: true, manualReview: 'lead', skipped: 'no_tree', note: '百度日更资源帖，链接有效' } },
  { id: '2fd099e1d67745a9b71429bf5d387309', status: 'passed', result: { kind: 'unknown', match: 'unmatched', legal: true, manualReview: 'lead', skipped: 'no_tree', note: '百度日更资源帖，链接有效' } },
  { id: 'aecfe5348a17434f8d981e934810d008', status: 'passed', result: { kind: 'unknown', match: 'unmatched', legal: true, manualReview: 'lead', skipped: 'no_tree', note: '百度日更资源帖，链接有效' } },
]
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  for (const v of verdicts) {
    await c.query('UPDATE share SET aiReviewStatus = ?, aiReviewResult = ?, aiReviewedAt = NOW(), updatedAt = NOW() WHERE id = ? AND aiReviewStatus IS NULL', [v.status, JSON.stringify(v.result), v.id])
    console.log('已审:', v.id, '→', v.status)
  }
  const left = (await c.query("SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND aiReviewStatus IS NULL"))[0] as any[]
  console.log('剩余未审查:', left[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
