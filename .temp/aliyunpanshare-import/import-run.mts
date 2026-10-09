/**
 * aliyunpanshare Excel 小范围试跑脚本（在 app 目录下执行，env 由 dotenv CLI 注入）：
 *   cd backend/apps/crossPlatformBackend
 *   cross-env NODE_ENV=development dotenv -e .env.development -- pnpm exec tsx ../../.temp/aliyunpanshare-import/import-run.ts [xlsx路径] [--go]
 * 默认只跑 preview（解析+洗净+查重统计，不写库）；加 --go 才启动导入，轮询到任务结束后查库回显。
 */
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import seq from '@/config/db'
import { shareExcelImportService } from '@/service/Share/ShareExcelImportService'

const args = process.argv.slice(2)
const xlsxPath = args.find(a => !a.startsWith('--')) ?? 'R:/frontAndBehind/.temp/aliyunpanshare-import/sample-10.xlsx'
const doImport = args.includes('--go')

const buffer = await readFile(xlsxPath)
console.log(`[1] 读取 ${xlsxPath}（${(buffer.length / 1024).toFixed(0)} KB），mode=${doImport ? 'IMPORT' : 'PREVIEW-ONLY'}`)

const preview = await shareExcelImportService.preview(buffer)
console.log('[2] preview 统计:', JSON.stringify({
  sheetCount: preview.sheetCount,
  totalRows: preview.totalRows,
  parsed: preview.parsed,
  skipped: preview.skipped,
  byPlatform: preview.byPlatform,
}, null, 2))
console.log('[3] 样例(前5):')
for (const s of preview.samples.slice(0, 5)) {
  console.log(`   ${s.platform} | ${s.title} | ${s.status === 0 ? '上架' : '下架'}`)
}

if (!doImport) {
  console.log('[完成] preview 模式未写库。确认无误后加 --go 执行导入。')
  await (seq as any).sequelize?.close?.().catch(() => {}); process.exit(0)
  process.exit(0)
}

const start = await shareExcelImportService.startImport(buffer, {
  userId: '',
  type: 'excel-import',
  label: 'aliyunpanshare 试跑导入',
})
console.log('[4] startImport:', JSON.stringify(start))
if (!start.jobId) {
  console.log('没有可导入的新记录（全部重复或为空），结束。')
  await (seq as any).sequelize?.close?.().catch(() => {}); process.exit(0)
  process.exit(0)
}

// 轮询任务结束（isRunning 为 protected，运行时可达；上限 10 分钟兜底）
const deadline = Date.now() + 10 * 60 * 1000
while ((shareExcelImportService as any).isRunning()) {
  await new Promise(r => setTimeout(r, 2000))
  if (Date.now() > deadline) { console.error('超时 10 分钟，退出轮询'); break }
}
console.log('[5] 导入任务已结束')

const db: any = (seq as any).default ?? seq
const Share = db.models.Share as any
const rows = await Share.findAll({
  attributes: ['title', 'platform', 'url', 'extractCode', 'status', 'sourceType', 'source', 'searchQuery'],
  where: { source: 'excel' },
  order: [['createdAt', 'DESC']],
  limit: 15,
  raw: true,
})
console.log(`[6] 库内 source=excel 最新 ${rows.length} 条:`)
for (const r of rows) {
  console.log(`   ${r.platform} | ${String(r.title).slice(0, 24)} | code=${r.extractCode ?? '-'} | ${r.searchQuery}`)
}
const count = await Share.count({ where: { source: 'excel' } })
console.log(`[7] source=excel 总数: ${count}`)
await (seq as any).sequelize?.close?.().catch(() => {}); process.exit(0)
