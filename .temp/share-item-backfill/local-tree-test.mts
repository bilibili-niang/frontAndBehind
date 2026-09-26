/** 本地建树直测：连生产 MySQL，对 2 条天翼资源探测建树 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

// 覆盖为生产 MySQL
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { verifyPanLink } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker.js')
const { buildFileTreeColumn } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.js')

const TEST_IDS = ['18fa4a304db049919bfce8f68358caf3', '95696115d2e94d58a1dbc4f16f0c8504']

async function main() {
  const Share = (db as any).models.Share
  for (const id of TEST_IDS) {
    const share = await Share.findByPk(id, { attributes: ['id', 'title', 'url', 'extractCode', 'platform'], raw: true })
    if (!share) { console.log(`skip ${id} (not found)`); continue }
    console.log(`探测 ${share.title} | ${share.platform} | ${(share.url || '').slice(0, 50)}`)
    try {
      const result = await verifyPanLink(share.url, { extractCode: share.extractCode, fetchTree: true })
      const fileTree = buildFileTreeColumn(result)
      console.log(`  linkStatus=${result.linkStatus} | 树=${!!fileTree?.tree} | 文件数=${fileTree?.fileCount ?? 0} | reason=${result.reason?.slice(0, 60)}`)
      if (fileTree?.tree) {
        await Share.update({ fileTree }, { where: { id } })
        console.log(`  ✅ 树已写入`)
      }
    } catch (e) {
      console.log(`  异常: ${e.message?.slice(0, 80)}`)
    }
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
