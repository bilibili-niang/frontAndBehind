/**
 * 提取码找回接口逻辑测试（直调项目正式 Service，不走 HTTP/鉴权壳）
 *
 * 覆盖 SharePasscodeRecoveryService 全部分支，用「已知答案」资源验证 outcome 分类：
 *   T1 空 ids          → 期望 BusinessError(400)
 *   T2 超 20 条         → 期望 BusinessError(400)
 *   T3 不存在的 id      → 期望 jobId=''（空目标不启动）
 *   T4 混合批次真跑：
 *     - 已有码资源（Re：从零，Zima/5PM5 已回填）  → has-code（零搜索）
 *     - 免码有树资源（归来，已补树）              → no-code-needed（零搜索）
 *     - 失效资源                                  → link-invalid（零搜索）
 *     - 不支持平台（阿里云盘）                    → unsupported（零搜索）
 *     - 真缺码活链（速度与激情7，已知无收录页）    → no-candidate（会烧 1~3 次 UAPI 搜索）
 *
 * 运行：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/quark-pwd-recovery/test-recover-api.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// ---- 项目正式代码 ----
import { sharePasscodeRecoveryService } from '../../backend/apps/crossPlatformBackend/src/service/Share/SharePasscodeRecoveryService'
import { providerConfigService } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/providerConfigService'
import { realtimeEventBus } from '../../backend/apps/crossPlatformBackend/src/realtime/eventBus'
import type { PasscodeRecoveryItemResult } from '../../backend/apps/crossPlatformBackend/src/service/Share/SharePasscodeRecoveryService'

const log = (msg: string) => console.log(`[test] ${msg}`)
const results: Array<{ name: string; pass: boolean; detail: string }> = []
const assert = (name: string, pass: boolean, detail: string) => {
  results.push({ name, pass, detail })
  log(`${pass ? '✅ PASS' : '❌ FAIL'} ${name} — ${detail}`)
}

async function pickTargets(conn: any) {
  const one = async (sql: string, args: any[] = []) => {
    const [rows]: any[] = await conn.query(sql, args)
    return rows?.[0]?.id ?? null
  }
  return {
    hasCode: await one(`SELECT id FROM share WHERE deletedAt IS NULL AND platform='QUARK' AND extractCode IN ('Zima','5PM5') LIMIT 1`),
    freeTree: await one(`SELECT id FROM share WHERE deletedAt IS NULL AND platform='QUARK' AND linkStatus=1 AND extractCode IS NULL AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL LIMIT 1`),
    invalid: await one(`SELECT id FROM share WHERE deletedAt IS NULL AND platform='QUARK' AND linkStatus=2 LIMIT 1`),
    missing: await one(`SELECT id FROM share WHERE deletedAt IS NULL AND url LIKE 'https://pan.quark.cn/s/eb69193d491a%' LIMIT 1`), // 速度与激情7（真缺码）
    aliyun: await one(`SELECT id FROM share WHERE deletedAt IS NULL AND platform='ALIYUN' AND linkStatus=1 AND (extractCode IS NULL OR extractCode='') LIMIT 1`)
  }
}

async function main() {
  // 先初始化 Sequelize 实例并注册模型（main.ts 启动链路做的不变式，直调 service 必须手动补）
  await import('../../backend/apps/crossPlatformBackend/src/config/db')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  log(`连接库: ${process.env.DATABASE_NAME}@${process.env.DATABASE_HOST}`)

  // 与 main.ts 启动链路一致：注册搜索 provider（找回任务依赖默认 provider）
  await providerConfigService.initialize()
  log('providerRegistry 已初始化')

  // ---- T1 空 ids → BusinessError ----
  try {
    await sharePasscodeRecoveryService.startJob({ ids: [] })
    assert('T1 空 ids 抛 400', false, '未抛错（异常）')
  } catch (e: any) {
    assert('T1 空 ids 抛 400', String(e?.message).includes('选择'), `message="${e?.message}"`)
  }

  // ---- T2 超 20 条 → BusinessError ----
  try {
    await sharePasscodeRecoveryService.startJob({ ids: Array.from({ length: 21 }, (_, i) => `fake${i}`) })
    assert('T2 超 20 条抛 400', false, '未抛错（异常）')
  } catch (e: any) {
    assert('T2 超 20 条抛 400', String(e?.message).includes('最多'), `message="${e?.message}"`)
  }

  // ---- T3 不存在的 id → jobId='' ----
  const t3 = await sharePasscodeRecoveryService.startJob({ ids: ['nonexistent0000000000000000'] })
  assert('T3 空目标返回空 jobId', t3.jobId === '' && t3.total === 0, `jobId="${t3.jobId}" total=${t3.total}`)

  // ---- T4 混合批次真跑 ----
  const targets = await pickTargets(conn)
  log(`测试目标: ${JSON.stringify(targets)}`)
  const mixed = [targets.hasCode, targets.freeTree, targets.invalid, targets.aliyun, targets.missing].filter(Boolean)
  if (mixed.length < 5) {
    log('⚠️ 部分目标未查到，T4 覆盖不全')
  }

  const start = await sharePasscodeRecoveryService.startJob({ ids: mixed })
  if (!start.jobId) {
    assert('T4 混合批次启动', false, 'jobId 为空')
  } else {
    // 订阅进度（模拟前端 WS）
    const events: any[] = []
    const unsubP = realtimeEventBus.subscribe(`share:passcode-recovery:${start.jobId}:progress`, e => events.push(e.data))
    let finished: any = null
    const unsubF = realtimeEventBus.subscribe(`share:passcode-recovery:${start.jobId}:finished`, e => { finished = e.data })

    log(`任务 ${start.jobId.slice(0, 8)} 启动，共 ${start.total} 条，等待完成…`)
    const deadline = Date.now() + 5 * 60_000
    while (!finished && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 1000))
    }
    unsubP(); unsubF()

    if (!finished) {
      assert('T4 任务完成', false, '5 分钟超时未收到 finished 事件')
    } else {
      const byId = new Map<string, PasscodeRecoveryItemResult>(finished.items.map((it: any) => [it.id, it]))
      const expect: Array<[string | null, string, string]> = [
        [targets.hasCode, 'has-code', '已有码跳过'],
        [targets.freeTree, 'no-code-needed', '免码诊断跳过'],
        [targets.invalid, 'link-invalid', '失效跳过'],
        [targets.aliyun, 'unsupported', '不支持平台'],
        [targets.missing, 'no-candidate', '真缺码无收录页']
      ]
      for (const [id, outcome, name] of expect) {
        if (!id) { assert(`T4 ${name}`, false, '目标未查到，跳过断言'); continue }
        const item = byId.get(id)
        const ok = item?.outcome === outcome
        assert(`T4 ${name} → ${outcome}`, ok, `实际=${item?.outcome ?? '未处理'}（${item?.message ?? ''}）`)
      }
      // 汇总一致性
      const sumOk = finished.recovered + finished.skipped + finished.failed === finished.total
        && finished.total === events.length
      assert('T4 汇总与进度事件数一致', sumOk, `total=${finished.total} recovered=${finished.recovered} skipped=${finished.skipped} failed=${finished.failed} progressEvents=${events.length}`)
      // 回填守卫：本轮预期 0 条 recovered（所有目标都不该被写入）
      assert('T4 无意外写库', finished.recovered === 0, `recovered=${finished.recovered}`)
    }
  }

  await conn.end()
  console.log('\n===== 测试汇总 =====')
  for (const r of results) console.log(`${r.pass ? '✅' : '❌'} ${r.name} — ${r.detail}`)
  const failed = results.filter(r => !r.pass).length
  console.log(`\n${results.length - failed}/${results.length} 通过`)
  if (failed > 0) process.exitCode = 1
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
