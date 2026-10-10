/**
 * 加速 demo · Step 1：连接验证（只读）
 *
 * 验证目标：.temp 脚本可以引用 app 服务层（tsx 读 app tsconfig 解析 @/ alias），
 * 并拿到 treeRefresh / metaEnrich 两条队列的真实余量。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/accelerate-demo/step1-verify.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

// 远程生产库（与 .temp 直连脚本先例同款只读口径）
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const { shareFileTreeService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareFileTreeService/index.js')
const { metaEnrichService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaEnrichService/index.js')
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default

const shareRepo = new ShareRepository()
const noTree = await shareRepo.countNoTreeRows()
const enrichQueue = await metaEnrichService.countQueue()

console.log('✓ app 服务层加载成功（@/ alias 解析正常）')
console.log(`  进程内批次锁状态：treeRunning=${(shareFileTreeService as any).isRunning()} enrichRunning=${(metaEnrichService as any).isRunning()}`)
console.log(`  noTree 队列余量：${noTree}`)
console.log(`  metaEnrich 队列余量：${enrichQueue}`)
process.exit(0)
