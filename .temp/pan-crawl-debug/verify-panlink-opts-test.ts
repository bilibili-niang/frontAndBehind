/**
 * 冒烟：verifyPanLink 新签名（Step 4 验收）
 *
 * 验证点（真实链接）：
 *  1. 夸克传码 + fetchTree → VALID + 树 + title（蝙蝠侠 xrGm）
 *  2. 夸克传码 + 不 fetchTree → VALID + title + 无树（快路径）
 *  3. 夸克不传码 → VALID + title（41008 修误杀；老版本这里判 INVALID）
 *  4. 夸克失效链接 → INVALID（HTTP 404 语义修正）
 *  5. 百度有效链接（老 HTML 路径不回归）→ VALID
 *  6. 阿里链接（老路径 ERROR/未知）→ 非 INVALID（不误杀）
 *
 * 运行：
 *  cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-panlink-opts-test.ts
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { verifyPanLink } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker'

async function main(): Promise<void> {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
  })
  const [rows]: any[] = await conn.query(`
    (SELECT id, url, extractCode, platform, linkStatus FROM share WHERE id = '0d29d2cd895d44a3a39d61467ecd6cb3')
    UNION ALL
    (SELECT id, url, extractCode, platform, linkStatus FROM share WHERE platform = 'QUARK' AND linkStatus = 2 AND deletedAt IS NULL LIMIT 2)
    UNION ALL
    (SELECT id, url, extractCode, platform, linkStatus FROM share WHERE platform = 'BAIDU' AND linkStatus = 1 AND deletedAt IS NULL LIMIT 1)
    UNION ALL
    (SELECT id, url, extractCode, platform, linkStatus FROM share WHERE platform = 'ALIYUN' AND deletedAt IS NULL LIMIT 1)
  `)
  await conn.end()

  const batman = rows.find(r => r.id.startsWith('0d29d2cd'))
  const quarkInvalid = rows.find(r => r.platform === 'QUARK' && r.linkStatus === 2 && !r.id.startsWith('0d29d2cd'))
  const baiduValid = rows.find(r => r.platform === 'BAIDU' && r.linkStatus === 1)
  const aliyun = rows.find(r => r.platform === 'ALIYUN')

  let pass = 0, fail = 0
  async function run(name: string, fn: () => Promise<void>) {
    try {
      await fn()
      console.log(`✅ ${name}`)
      pass++
    } catch (e: any) {
      console.log(`❌ ${name}: ${e.message}`)
      fail++
    }
  }
  const assert = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg) }

  if (batman) {
    await run('1. 夸克传码+树 → VALID+树+title', async () => {
      const r = await verifyPanLink(batman.url, { extractCode: batman.extractCode, fetchTree: true })
      console.log(`   linkStatus=${r.linkStatus} title=${JSON.stringify(r.title)?.slice(0, 60)} tree=${r.tree ? `${(r.tree.children || []).length} 子项` : 'null'} fileCount=${r.fileCount} totalSize=${r.totalSize} 耗时=${r.elapsedMs}ms`)
      assert(r.linkStatus === 1, `linkStatus 期望 1 实际 ${r.linkStatus}`)
      assert(!!r.tree, '树应为空对象')
      assert(!!r.title, 'title 应非空')
    })
    await new Promise(r => setTimeout(r, 800))
    await run('2. 夸克传码不抓树 → VALID+title+无树', async () => {
      const r = await verifyPanLink(batman.url, { extractCode: batman.extractCode, fetchTree: false })
      console.log(`   linkStatus=${r.linkStatus} tree=${r.tree ?? 'null'} 耗时=${r.elapsedMs}ms`)
      assert(r.linkStatus === 1, `linkStatus 期望 1 实际 ${r.linkStatus}`)
      assert(!r.tree, '树应为 null')
    })
    await new Promise(r => setTimeout(r, 800))
    await run('3. 夸克不传码 → VALID+title（41008 修误杀）', async () => {
      const r = await verifyPanLink(batman.url, {})
      console.log(`   linkStatus=${r.linkStatus} reason=${r.reason} title=${JSON.stringify(r.title)?.slice(0, 50)}`)
      assert(r.linkStatus === 1, `linkStatus 期望 1（老版本此处误判 2 INVALID）实际 ${r.linkStatus}`)
      assert(!!r.title, 'title 应非空（41008 data.title）')
    })
  }
  if (quarkInvalid) {
    await new Promise(r => setTimeout(r, 800))
    await run('4. 夸克失效 → INVALID', async () => {
      const r = await verifyPanLink(quarkInvalid.url)
      console.log(`   linkStatus=${r.linkStatus} reason=${r.reason}`)
      assert(r.linkStatus === 2, `期望 2 实际 ${r.linkStatus}`)
    })
  }
  if (baiduValid) {
    await new Promise(r => setTimeout(r, 800))
    await run('5. 百度有效（老 HTML 路径不回归）→ VALID', async () => {
      const r = await verifyPanLink(baiduValid.url, { extractCode: baiduValid.extractCode })
      console.log(`   linkStatus=${r.linkStatus} reason=${r.reason} title=${JSON.stringify(r.title)}`)
      assert(r.linkStatus === 1, `期望 1 实际 ${r.linkStatus}`)
    })
  }
  if (aliyun) {
    await new Promise(r => setTimeout(r, 800))
    await run('6. 阿里（老路径）→ 不误杀 INVALID', async () => {
      const r = await verifyPanLink(aliyun.url)
      console.log(`   linkStatus=${r.linkStatus} reason=${r.reason}`)
      assert(r.linkStatus !== 2, `不应 INVALID 实际 ${r.linkStatus}`)
    })
  }

  console.log(`\n========== 汇总: ${pass} PASS / ${fail} FAIL ==========`)
  if (fail > 0) process.exitCode = 1
}

main().catch(e => {
  console.error('冒烟失败:', e?.message || e)
  process.exitCode = 1
})
