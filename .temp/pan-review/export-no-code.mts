import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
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
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const rows = (await c.query("SELECT id, title, url FROM share WHERE deletedAt IS NULL AND hasTree = 0 AND platform = 'BAIDU' AND (extractCode IS NULL OR extractCode = '') AND linkCheckReason LIKE '%需提取码%' ORDER BY createdAt"))[0] as any[]
  let inUrl = 0, inTitle = 0, none = 0
  const lines: string[] = []
  for (const r of rows) {
    const pwdUrl = r.url.match(/[?&](?:pwd|p)=([0-9a-zA-Z]{4})(?=&|$)/i)?.[1] ?? ''
    const pwdTitle = r.title.match(/(?:提取码|访问码|密码)[:：\\s]*([0-9a-zA-Z]{4})/i)?.[1] ?? ''
    const code = pwdUrl || pwdTitle
    if (pwdUrl) inUrl++
    else if (pwdTitle) inTitle++
    else none++
    lines.push((code ? '[码:' + code + '] ' : '[无码] ') + r.title + ' | ' + r.url + ' | id=' + r.id)
  }
  const header = [
    '需提取码但未提供的百度资源清单（' + rows.length + ' 条）',
    '生成时间: ' + new Date().toISOString(),
    'URL 含码: ' + inUrl + ' · 标题含码: ' + inTitle + ' · 两者都无: ' + none,
    '格式: [码:xxx]（可回补时展示捕获到的码） 标题 | 链接 | id',
    '='.repeat(60), '',
  ]
  writeFileSync(path.join(scriptDir, 'no-code-baidu-resources.txt'), header.concat(lines).join('\n'), 'utf8')
  console.log('总数: ' + rows.length + ' · URL含码 ' + inUrl + ' · 标题含码 ' + inTitle + ' · 都无 ' + none)
  console.log('--- 样本 8 条 ---')
  lines.slice(0, 8).forEach((l) => console.log('  ' + l.slice(0, 150)))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
