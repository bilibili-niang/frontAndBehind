/**
 * 小范围建树：对 source=excel 的最近导入记录跑 ids 模式文件树刷新（上限 50）。
 * 跑法同 import-run.mts；可选参数 = 数量（默认 10）。
 * 完成后回显每条 fileTree 的根节点类型/名称/children 数——验证「树根为文件」的真实形态。
 */
import seq from '@/config/db'
import { shareFileTreeService } from '@/service/Share/ShareFileTreeService'

const limit = Math.min(50, Number(process.argv[2]) || 10)
const db: any = (seq as any).default ?? seq
const Share = db.models.Share as any
const Op = (db as any).Sequelize.Op

// 本次批次 = 本次导入的 sheet 名（网盘资源）且尚未建树；09-30 老波次是 资源清单
// 第二个参数 force = 强制重探（含已有树的行，用于树形态升级验证）
const force = process.argv[3] === 'force'
const rows = await Share.findAll({
  attributes: ['id', 'title', 'platform'],
  where: force
    ? { source: 'excel', searchQuery: { [Op.like]: '%#excel#网盘资源%' } }
    : { source: 'excel', searchQuery: { [Op.like]: '%#excel#网盘资源%' }, fileTree: null as any },
  order: [['createdAt', 'DESC']],
  limit: 50,
  raw: true,
})
const batch = rows.slice(0, limit)
console.log(`[1] 取到 ${batch.length} 条待建树（platform 分布: ${JSON.stringify(batch.reduce((a: any, r: any) => ({ ...a, [r.platform]: (a[r.platform] ?? 0) + 1 }), {}))}）`)

const start = await shareFileTreeService.startJob({ ids: batch.map((r: any) => r.id) })
console.log('[2] startJob:', JSON.stringify(start))
if (!start.jobId) {
  console.log('无可处理条目，结束')
  await (seq as any).sequelize?.close?.().catch(() => {})
  process.exit(0)
}

const deadline = Date.now() + 8 * 60 * 1000
while ((shareFileTreeService as any).isRunning()) {
  await new Promise(r => setTimeout(r, 3000))
  if (Date.now() > deadline) { console.error('超时 8 分钟'); break }
}
console.log('[3] 建树任务已结束，回读 fileTree：')

const after = await Share.findAll({
  attributes: ['id', 'title', 'platform', 'fileTree'],
  where: { id: batch.map((r: any) => r.id) },
  raw: true,
})
for (const r of after) {
  const ft = typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree
  if (!ft?.tree) {
    console.log(`  ${r.platform.padEnd(7)} | ${String(r.title).slice(0, 22).padEnd(22)} | 无树 (fileCount=${ft?.fileCount ?? '-'}, noTreeProbedAt=${ft?.noTreeProbedAt ? 'Y' : '-'})`)
    continue
  }
  const root = ft.tree
  const kids = root.children ?? []
  console.log(
    `  ${r.platform.padEnd(7)} | ${String(r.title).slice(0, 22).padEnd(22)} | 根类型=${root.type} 根名="${String(root.name).slice(0, 20)}" 直接子项=${kids.length} fileCount=${ft.fileCount} truncated=${ft.truncated}`,
  )
  for (const k of kids.slice(0, 3)) {
    console.log(`      - [${k.type}] ${String(k.name).slice(0, 50)}${k.fid ? ' (fid✓)' : ''}`)
  }
}
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
