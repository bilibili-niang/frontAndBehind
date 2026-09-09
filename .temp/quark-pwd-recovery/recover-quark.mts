/**
 * 夸克无文件树资源提取码找回 demo
 *
 * 业务逻辑全部走项目正式代码（非复制品）：
 * - verifyQuarkPasscode  quarkProber 导出的轻量取件码验证（token 接口）
 * - searchPasscodeCandidates  LinkCheck/passcodeRecovery 导出的反搜+配对
 * - UapiProvider  PanCrawl/search 的正式搜索封装（apiKey 读 cron_config 表）
 *
 * 流程：查库取「夸克 + 无文件树 + 活着 + 无码」→ 逐条先诊断当前状态
 * （need-code 才进找码；ok=码不缺缺树另有原因；invalid=失效跳过）
 * → 反搜配对候选码 → 逐个夸克 verify → 命中即回填远程库 extractCode（无码守卫）。
 *
 * 运行（tsx --tsconfig 解析项目 @/ 别名）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/quark-pwd-recovery/recover-quark.mts [limit]
 */
import path from 'node:path'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// ---- 项目正式代码（@/ 别名靠 --tsconfig 解析） ----
import { verifyQuarkPasscode } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/quarkProber'
import { searchPasscodeCandidates } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/passcodeRecovery'
import { UapiProvider } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider'
import { RateLimitError } from '../../backend/apps/crossPlatformBackend/src/utils/httpFetch'

const LIMIT = Number(process.argv[2]) || 0 // 0 = 不限
const ROW_INTERVAL_MS = 1500
const SEARCH_RETRY_TIMES = 3
const OUT_FILE = path.resolve(__dirname, `recover-report-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)}.json`)

const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** UAPI 正式封装包上 500 瞬时波动重试（RateLimitError 不重试直接终止） */
function makeSearch(provider: UapiProvider) {
  return async (query: string) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const page = await provider.search(query, 1)
        return page.results
      } catch (e: any) {
        if (e instanceof RateLimitError) throw e
        const retriable = attempt < SEARCH_RETRY_TIMES && /HTTP 5\d\d/.test(String(e?.message))
        if (!retriable) throw e
        log('WARN', `UAPI ${e?.message}，第 ${attempt}/${SEARCH_RETRY_TIMES} 次重试（3s 后）: ${query}`)
        await sleep(3000)
      }
    }
  }
}

async function loadUapiKey(conn: any): Promise<string> {
  const [rows]: any[] = await conn.query(`SELECT configValue AS v FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`)
  const providers = JSON.parse(rows?.[0]?.v || '[]')
  const uapi = providers.find((p: any) => /uapi/i.test(p.type) && p.isEnabled !== false)
  const apiKey = uapi?.config?.apiKey
  if (!apiKey) throw new Error('cron_config 未找到启用的 UAPI provider apiKey')
  log('INFO', `UAPI apiKey 就绪（${String(apiKey).slice(0, 8)}***)`)
  return apiKey
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })

  // 目标集：夸克 + 无文件树 + 活着 + 无码
  const NOTREE = `(fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') IS NULL)`
  const [rows]: any[] = await conn.query(
    `SELECT id, title, url, COALESCE(searchQuery, '') AS searchQuery, linkCheckReason
       FROM share
      WHERE deletedAt IS NULL AND platform = 'QUARK' AND ${NOTREE}
        AND (extractCode IS NULL OR extractCode = '') AND linkStatus = 1
      ORDER BY createdAt DESC ${LIMIT ? `LIMIT ${LIMIT}` : ''}`)
  log('INFO', `目标集 ${rows.length} 条（夸克/无树/活链/无码${LIMIT ? `，limit=${LIMIT}` : ''}）`)

  const provider = new UapiProvider({ apiKey: await loadUapiKey(conn), limit: 10 })
  const search = makeSearch(provider)

  const results: any[] = []
  let recovered = 0

  for (const [i, row] of rows.entries()) {
    const head = `[${i + 1}/${rows.length}] ${row.id.slice(0, 8)} "${String(row.title).slice(0, 30)}"`
    log('INFO', `${head} ${row.url}`)
    const item: any = { id: row.id, title: row.title, url: row.url, dbReason: row.linkCheckReason }

    try {
      // ① 诊断现状：空码打 token —— need-code 才值得找码；ok=码不缺；invalid=失效
      const diag = await verifyQuarkPasscode(row.url, '')
      item.diagnosis = diag
      log('INFO', `  诊断 → ${diag.kind}（${diag.message}${diag.title ? `，页面标题=${diag.title}` : ''}）`)

      if (diag.kind === 'invalid' || diag.kind === 'error') {
        item.action = 'skipped'
        log('WARN', `  跳过：${diag.kind === 'invalid' ? '分享已失效/取消' : '网络或风控异常'}`)
      } else if (diag.kind === 'ok') {
        item.action = 'skipped'
        item.skipNote = '空码即可通过（分享本身无码），缺树不是缺码导致，属另一问题'
        log('WARN', `  跳过：空码即可通过 → 无树原因不是缺码（stoken 正常），记录待查`)
      } else {
        // ② 反搜配对候选码
        const found = await searchPasscodeCandidates('QUARK', { url: row.url, title: row.title, searchQuery: row.searchQuery }, { search })
        item.search = { queries: found.queries, outcome: found.outcome, hitPages: found.hitPages, candidates: found.candidates }
        log('INFO', `  反搜 → ${found.outcome}，候选码 [${found.candidates.join(', ') || '无'}]（queries: ${found.queries.join(' / ')}）`)

        if (found.candidates.length === 0) {
          item.action = 'no-candidate'
        } else {
          // ③ 逐候选夸克实证
          item.verifies = []
          for (const code of found.candidates) {
            await sleep(ROW_INTERVAL_MS)
            const v = await verifyQuarkPasscode(row.url, code)
            item.verifies.push({ code, ...v })
            log('INFO', `  verify "${code}" → ${v.kind}（${v.message}）`)
            if (v.ok) break
          }
          const hit = item.verifies.find((v: any) => v.ok)
          if (hit) {
            // ④ 命中回填（无码守卫：只更新仍无码的行）
            const [upd]: any = await conn.query(
              `UPDATE share SET extractCode = ? WHERE id = ? AND (extractCode IS NULL OR extractCode = '')`,
              [hit.code, row.id])
            item.action = upd.affectedRows > 0 ? 'recovered' : 'update-skip'
            item.updated = upd.affectedRows > 0
            if (item.updated) recovered++
            log(item.updated ? 'OK' : 'WARN', `  回填 "${hit.code}" → affectedRows=${upd.affectedRows}`)
          } else {
            item.action = 'verify-failed'
          }
        }
      }
    } catch (e: any) {
      item.action = 'error'
      item.error = String(e?.message || e)
      log('ERROR', `  处理异常: ${item.error}`)
      if (e instanceof RateLimitError) {
        log('ERROR', 'UAPI 限额熔断，终止后续处理（已处理结果不回滚）')
        results.push(item)
        break
      }
    }

    results.push(item)
    if (i < rows.length - 1) await sleep(ROW_INTERVAL_MS)
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    target: 'share 表 QUARK / 无 fileTree.tree / linkStatus=1 / 无 extractCode',
    total: results.length,
    recovered,
    byAction: results.reduce((acc: any, r) => { acc[r.action] = (acc[r.action] || 0) + 1; return acc }, {}),
    results,
  }
  writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2), 'utf8')
  console.log('\n=== 汇总 ===')
  console.log(`处理 ${summary.total} 条 | 找回回填 ${recovered} 条`)
  console.log(`动作分布: ${JSON.stringify(summary.byAction)}`)
  console.log(`报告: ${OUT_FILE}`)

  await conn.end()
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
