/**
 * 只读探针：用新 prompt 让 LLM 重新识别生产库未识别样本（不写库）
 * 运行：cd backend/apps/crossPlatformBackend
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/probe-llm.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { initDatabase } from '../../backend/apps/crossPlatformBackend/src/utils/database-check'
import { chat } from '../../backend/apps/crossPlatformBackend/src/service/Llm/llmClient'
import { buildSystemPrompt, buildUserPrompt, parseReviewOutput } from '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/prompts'

const appDir = path.resolve(process.cwd())
const req = createRequire(path.join(appDir, 'package.json'))
const mysql = req('mysql2/promise')
function envVal(file: string, key: string): string {
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith(key + '=')) return line.slice(key.length + 1).trim()
  }
  return ''
}
const envFile = path.join(appDir, '.env')
const cfg = {
  host: envVal(envFile, 'DATABASE_HOST'),
  port: Number(envVal(envFile, 'DATABASE_PORT') || 3306),
  user: envVal(envFile, 'USER_NAME') || 'root',
  password: envVal(envFile, 'DATABASE_PASSWORD'),
  database: envVal(envFile, 'DATABASE_NAME') || 'admin_project',
}

const ids = [
  '1f0c426f73e54c778547881fddf21db1', // 抓特务 / Zte五
  '0bf624f458d64bd99eda6e5c58586bac', // 这个杀手不太冷 / 导演剪辑版
  '703e10bcefb34d579fd11ef198b220e2', // 哆啦A梦剧场版 / 合集
  'a59fe51278e04174a7583ded0167dc0b', // 绝命毒师 / 绝-M-D师电影
]

await initDatabase()
const conn = await mysql.createConnection(cfg)
const system = buildSystemPrompt()
for (const id of ids) {
  const [rows]: any[] = await conn.query('SELECT title, fileTree FROM share WHERE id = ?', [id])
  const row = rows[0]
  if (!row) continue
  const tree = typeof row.fileTree === 'string' ? JSON.parse(row.fileTree) : row.fileTree
  const lines: string[] = []
  const walk = (node: any, depth: number) => {
    if (lines.length >= 80 || !node) return
    lines.push('  '.repeat(depth) + node.name + (node.type === 'file' ? '' : '/'))
    for (const c of node.children ?? []) walk(c, depth + 1)
  }
  walk(tree?.tree ?? tree, 0)
  const user = buildUserPrompt({ title: String(row.title || ''), platform: 'quark', tmdbMeta: null, treeText: lines.join('\n'), treeKind: 'video' })
  try {
    const { text } = await chat({ system, user })
    const result = parseReviewOutput(text)
    console.log(`\n分享标题: ${row.title}`)
    console.log(`  旧 works 标题见 aiReviewResult；新 LLM 输出: ${JSON.stringify((result.works ?? []).map((w: any) => w.title))}`)
    console.log(`  kind=${result.kind} match=${result.match} works数=${(result.works ?? []).length}`)
  } catch (e: any) {
    console.log(`\n分享标题: ${row.title} → LLM 调用失败: ${String(e?.message || e).slice(0, 160)}`)
  }
}
await conn.end()
