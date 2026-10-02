/**
 * 进度看板（只读）：全量识别任务实时状态
 * 用法：../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/progress.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd() + '/package.json'))
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

const countFiles = (dir: string, re: RegExp) => fs.readdirSync(dir).filter(f => re.test(f)).length

async function main() {
  const Share = (db as any).models.Share
  const [total, remaining, online] = await Promise.all([
    Share.count({ where: { deletedAt: null } }),
    Share.count({ where: { deletedAt: null, aiReviewStatus: null } }),
    Share.count({ where: { deletedAt: null, aiReviewStatus: null, status: 0 } })
  ])
  const reviewedTotal = total - remaining
  const batches = countFiles(path.resolve(__dirname, 'batches'), /^batch-\d+\.json$/)
  const packs = countFiles(path.resolve(__dirname, 'notree'), /^pack-\d+\.json$/)
  const identified = countFiles(path.resolve(__dirname, 'identified'), /\.review\.json$/)
  const receipts = countFiles(path.resolve(__dirname, 'receipts'), /\.done\.json$/)
  const requeue: string[] = fs.existsSync(path.resolve(__dirname, 'requeue.json'))
    ? JSON.parse(fs.readFileSync(path.resolve(__dirname, 'requeue.json'), 'utf-8')) : []
  const doneProbe: Record<string, string> = fs.existsSync(path.resolve(__dirname, 'reprobe-done.json'))
    ? JSON.parse(fs.readFileSync(path.resolve(__dirname, 'reprobe-done.json'), 'utf-8')) : {}

  console.log(`==== 全量识别进度 ${new Date().toLocaleString()} ====`)
  console.log(`库内未审剩余: ${remaining}（其中上架中 ${online}）｜ 已审总量(全库): ${reviewedTotal}`)
  console.log(`导出: 树批 ${batches} + 无树包 ${packs} ｜ 识别产物 ${identified} ｜ 落库回执 ${receipts}`)
  console.log(`疑树重排待重审: ${requeue.length} ｜ 重探已完成: ${Object.keys(doneProbe).length}`)
  await (db as any).close()
}
main().catch((e) => { console.error('ERR', e); process.exit(1) })
