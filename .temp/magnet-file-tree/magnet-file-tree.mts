/**
 * 磁力/电驴资源补 share.fileTree 文件树（.temp/magnet-file-tree/）
 *
 * 背景：0923 影巢备份收录（sourceType='import'）落库 1587 条 MAGNET 资源无文件树
 * （ed2k 439 + magnet:? 1148），详情页文件树展示与「内容体积」聚合（computeContentSize
 * 的 evidence 路径体积兜底）无树可用。HAS_TREE 门槛对 MAGNET 平台豁免（见
 * ShareRepository.buildPublicScopeWhere），补树不影响其公开可见性，只补展示与体积。
 *
 * 策略：
 *  - ed2k：文件名/大小在链接第 3/4 段，直接建单文件树（零网络）
 *  - magnet:?xt=urn:btih:…：itorrents.org HTTP 镜像 → 失败走 DHT(BEP5) + ut_metadata(BEP9)
 *    拉 info dict（SHA1 校验），构建与网盘同契约的 FileTreeColumn（tree-build.ts）
 *  - 只写 fileTree 列（不碰 linkStatus 等健康字段）；只补 fileTree IS NULL 行，幂等可重跑
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --selftest
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --url 'magnet:?xt=urn:btih:…'
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --dry
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --limit 20
 *   ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --tag prod
 * 开关：--only=ed2k|magnet  --concurrency 4  --budget-ms 90000  --no-http  --no-dht  --tag <名>
 * 生产：dotenv -e .env.production -- tsx <同上> --tag prod（env 先设好，脚本内 .env.development 不覆盖）
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))

const args = process.argv.slice(2)
const argOf = (flag: string) => {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1] : undefined
}
const DRY = args.includes('--dry')
const SELFTEST = args.includes('--selftest')
const URL_MODE = argOf('--url')
const TAG = String(argOf('--tag') || 'dev')
const LIMIT = Number(argOf('--limit') || 0)
const ONLY = String(argOf('--only') || '')
const CONCURRENCY = Math.max(1, Number(argOf('--concurrency') || 4))
const BUDGET_MS = Math.max(5000, Number(argOf('--budget-ms') || 90000))
const ALLOW_HTTP = !args.includes('--no-http')
const ALLOW_DHT = !args.includes('--no-dht')
const VERBOSE = args.includes('--verbose')

const fmtSize = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = n
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${v.toFixed(v >= 100 || u === 0 ? 0 : 1)}${units[u]}`
}

const { parseMagnet, parseEd2k, base32ToHex } = await import('./magnet-parse')
const { fetchTorrentMeta } = await import('./torrent-meta')
const { buildTreeFromInfo, buildTreeFromEd2k } = await import('./tree-build')
const { decode, encode, decodeTopDictRanges } = await import('./bencode')

// ---------- 自测：纯函数断言，不联网不连库 ----------

function selftest(): number {
  let failed = 0
  const eq = (name: string, got: unknown, want: unknown) => {
    const ok = JSON.stringify(got) === JSON.stringify(want)
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`}`)
  }
  // bencode 编解码
  eq('bencode int', encode(7).toString('latin1'), 'i7e')
  eq('bencode str', encode(Buffer.from('spam')).toString('latin1'), '4:spam')
  eq('bencode list', encode([1, Buffer.from('a')]).toString('latin1'), 'li1e1:ae')
  eq('bencode dict 键排序', encode({ b: 1, a: 2 }).toString('latin1'), 'd1:ai2e1:bi1ee')
  eq('bencode 裸字符串（KRPC 用，曾致无限递归）', encode('q').toString('latin1'), '1:q')
  eq('bencode KRPC 字典', encode({ y: 'q', q: 'ping' }).toString('latin1'), 'd1:q4:ping1:y1:qe')
  const dict = decode(Buffer.from('d3:bar4:spam3:fooli1ei2eee')) as any
  eq('bencode decode dict', { bar: dict.bar.toString(), foo: dict.foo }, { bar: 'spam', foo: [1, 2] })
  // 顶层 dict 区间：info 原始字节可回溯
  const t = Buffer.from('d4:infod4:name4:test6:lengthi5eee')
  const tr = decodeTopDictRanges(t)!
  eq('decodeTopDictRanges info 原始字节', t.subarray(tr.ranges.info[0], tr.ranges.info[1]).toString(), 'd4:name4:test6:lengthi5ee')
  // base32 btih：32 字符合法输入应解出 40 位 hex
  const hex = base32ToHex('MFRGGZDFMZTWQ2LKNNWG23TPONXWGLZ7')
  eq('base32 长度', hex?.length, 40)
  // magnet 解析
  const pm = parseMagnet('magnet:?xt=urn:btih:0123456789ABCDEF0123456789ABCDEF01234567&dn=My+Show+S01&tr=udp%3A%2F%2Ft.example%3A80&xl=12345')
  eq('magnet hex btih', pm.infohashHex, '0123456789abcdef0123456789abcdef01234567')
  eq('magnet dn', pm.displayName, 'My Show S01')
  eq('magnet xl', pm.xl, 12345)
  eq('magnet tr', pm.trackers, ['udp://t.example:80'])
  const pm32 = parseMagnet('magnet:?xt=urn:btih:MFRGGZDFMZTWQ2LKNNWG23TPONXWGLZ7')
  eq('magnet base32 btih', pm32.infohashHex, hex)
  // ed2k 解析
  const pe = parseEd2k('ed2k://|file|%E7%94%B5%E5%BD%B1.mkv|734003200|ABCDEF1234567890ABCDEF1234567890|/')
  eq('ed2k 名称', pe?.name, '电影.mkv')
  eq('ed2k 大小', pe?.size, 734003200)
  // 树构建：单文件种子
  const single = buildTreeFromInfo({ name: Buffer.from('a.mkv'), length: 100 })
  eq('单文件种子根即文件', single?.tree, { name: 'a.mkv', type: 'file', size: 100 })
  eq('单文件种子 fileCount', single?.fileCount, 1)
  // 树构建：壳目录提升
  const shell = buildTreeFromInfo({
    name: Buffer.from('Show S01'),
    files: [
      { path: ['Show S01', 'E01.mkv'].map((s) => Buffer.from(s)), length: 10 },
      { path: ['Show S01', 'Subs', 'E01.ass'].map((s) => Buffer.from(s)), length: 2 }
    ]
  })!
  eq('壳目录提升为根', shell.tree?.name, 'Show S01')
  eq('壳目录 fileCount=3 文件+2 目录-1 根', shell.fileCount, 4) // 2 文件 + 2 目录（壳 + Subs）
  eq('壳目录 totalSize', shell.totalSize, 12)
  // ed2k 直建树
  const e2k = buildTreeFromEd2k('电影.mkv', 734003200)
  eq('ed2k 树', e2k.tree, { name: '电影.mkv', type: 'file', size: 734003200 })
  console.log(failed ? `selftest ${failed} 项失败` : 'selftest 全部通过')
  return failed
}

/** base32ToHex 顶部 import 直出（selftest 直用） */

async function main() {
  if (SELFTEST) {
    process.exit(selftest() ? 1 : 0)
  }

  // ---------- 单链接实网测试（不连库）----------
  if (URL_MODE) {
    const url = String(URL_MODE)
    if (url.startsWith('magnet:')) {
      const pm = parseMagnet(url)
      console.log(`解析：btih=${pm.infohashHex} dn=${pm.displayName} xl=${pm.xl ?? '-'}`)
      if (!pm.infohashHex) {
        console.error('无有效 btih')
        process.exit(1)
      }
      const t0 = Date.now()
      const meta = await fetchTorrentMeta(pm.infohashHex, {
        budgetMs: BUDGET_MS,
        allowHttp: ALLOW_HTTP,
        allowDht: ALLOW_DHT,
        log: VERBOSE ? (l) => console.log(`  ${l}`) : undefined
      })
      if (!meta) {
        console.error(`抓取失败（${Date.now() - t0}ms）`)
        process.exit(1)
      }
      const col = buildTreeFromInfo(meta.info)
      console.log(`抓取成功 via=${meta.via} ${Date.now() - t0}ms peersSeen=${meta.peersSeen}`)
      if (!col) {
        console.error('info 解析不出文件')
        process.exit(1)
      }
      console.log(`fileCount=${col.fileCount} totalSize=${fmtSize(col.totalSize)} truncated=${col.truncated}`)
      console.log(JSON.stringify(col.tree, null, 2).slice(0, 3000))
      return
    }
    if (url.startsWith('ed2k://')) {
      const pe = parseEd2k(url)
      if (!pe) {
        console.error('ed2k 解析失败')
        process.exit(1)
      }
      const col = buildTreeFromEd2k(pe.name, pe.size)
      console.log(`ed2k 直建树：${JSON.stringify(col)}`)
      return
    }
    console.error('--url 仅支持 magnet:/ed2k:// 链接')
    process.exit(1)
  }

  // ---------- 主流程：连库补树 ----------
  const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
  dotenv.config({ path: '.env.development' }) // 生产由 dotenv -e .env.production 预设 env，此处不覆盖
  // db 模块按 cwd 解析：本地 cwd=backend/apps/crossPlatformBackend，容器内 cwd=/app/apps/crossPlatformBackend，两端同构
  const db: any = (await import(pathToFileURL(path.resolve(process.cwd(), 'src/config/db.js')).href)).default
  const { Op } = requireFromApp('sequelize')

  const rows = (await db.models.Share.findAll({
    where: {
      platform: 'MAGNET',
      sourceType: 'import',
      status: 0,
      [Op.or]: [{ fileTree: null }, { 'fileTree.tree': 'null' }]
    },
    attributes: ['id', 'title', 'url'],
    order: [['createdAt', 'ASC']]
  })) as any[]
  let todo = rows.map((r) => ({ id: String(r.id), title: String(r.title || ''), url: String(r.url || '') }))
  if (ONLY === 'ed2k') todo = todo.filter((r) => r.url.startsWith('ed2k://'))
  if (ONLY === 'magnet') todo = todo.filter((r) => r.url.startsWith('magnet:'))
  if (LIMIT > 0) todo = todo.slice(0, LIMIT)

  console.log(
    `[env] DB=${process.env.DATABASE_HOST}/${process.env.DATABASE_NAME} 待处理=${todo.length}` +
      `（ed2k=${todo.filter((r) => r.url.startsWith('ed2k://')).length} magnet=${todo.filter((r) => r.url.startsWith('magnet:')).length}）` +
      `${DRY ? ' [dry 不写库不联网]' : ''} 并发=${CONCURRENCY} 预算=${BUDGET_MS}ms http=${ALLOW_HTTP} dht=${ALLOW_DHT}`
  )
  if (!todo.length) {
    await db.close()
    return
  }

  const resultsPath = path.resolve(__dirname, `results-${TAG}.jsonl`)
  const appendLine = (obj: Record<string, unknown>) => {
    if (DRY) return
    fs.appendFileSync(resultsPath, JSON.stringify(obj) + '\n')
  }

  const stats = { ok: 0, no_hash: 0, no_meta: 0, err: 0, viaHttp: 0, viaDht: 0 }
  let done = 0
  let aborted = false
  const onSig = () => {
    if (aborted) process.exit(130)
    aborted = true
    console.log('[sig] 收到中断信号：当前条目完成后停止派发新任务（已写入的树保留，重跑幂等）')
  }
  process.on('SIGINT', onSig)
  process.on('SIGTERM', onSig)

  const writeTree = async (id: string, col: ReturnType<typeof buildTreeFromEd2k>) => {
    if (DRY) return
    await db.models.Share.update({ fileTree: col }, { where: { id } })
  }

  const handleRow = async (row: { id: string; title: string; url: string }) => {
    const t0 = Date.now()
    let status = 'ok'
    let via = ''
    let fileCount: number | null = null
    let totalSize: number | null = null
    if (DRY) {
      // dry：只做解析级统计（ed2k 可直建树；magnet 只验 btih 可解析），不写库不联网
      status = row.url.startsWith('ed2k://')
        ? parseEd2k(row.url)
          ? 'ok'
          : 'no_hash'
        : row.url.startsWith('magnet:')
          ? parseMagnet(row.url).infohashHex
            ? 'ok'
            : 'no_hash'
          : 'no_hash'
      stats[status] = (stats[status] ?? 0) + 1
      done++
      console.log(`[${done}/${todo.length}] ${status.padEnd(7)} dry  解析级统计（不联网）id=${row.id} ${row.title.slice(0, 40)}`)
      return
    }
    try {
      if (row.url.startsWith('ed2k://')) {
        const pe = parseEd2k(row.url)
        if (!pe) {
          status = 'no_hash'
        } else {
          const col = buildTreeFromEd2k(pe.name, pe.size)
          await writeTree(row.id, col)
          fileCount = col.fileCount
          totalSize = col.totalSize
        }
      } else if (row.url.startsWith('magnet:')) {
        const pm = parseMagnet(row.url)
        if (!pm.infohashHex) {
          status = 'no_hash'
        } else {
          const meta = await fetchTorrentMeta(pm.infohashHex, {
            budgetMs: BUDGET_MS,
            allowHttp: ALLOW_HTTP,
            allowDht: ALLOW_DHT,
            log: VERBOSE ? (l) => console.log(`  ${l}`) : undefined
          })
          if (!meta) {
            status = 'no_meta'
          } else {
            const col = buildTreeFromInfo(meta.info)
            if (!col) {
              status = 'no_meta'
            } else {
              via = meta.via
              if (via === 'http') stats.viaHttp++
              else stats.viaDht++
              await writeTree(row.id, col)
              fileCount = col.fileCount
              totalSize = col.totalSize
            }
          }
        }
      } else {
        status = 'no_hash'
      }
    } catch (e: any) {
      status = 'err'
      if (stats.err <= 5) console.error(`  ERR id=${row.id}: ${e?.message || e}`)
    }
    stats[status === 'ok' ? 'ok' : status] = (stats[status === 'ok' ? 'ok' : status] ?? 0) + 1
    done++
    const ms = Date.now() - t0
    console.log(`[${done}/${todo.length}] ${status.padEnd(7)} ${via || '-'.padEnd(4)} files=${fileCount ?? '-'} ${fmtSize(totalSize).padStart(8)} ${String(ms).padStart(6)}ms id=${row.id} ${row.title.slice(0, 40)}`)
    appendLine({ t: new Date().toISOString(), id: row.id, status, via, ms, fileCount, totalSize })
  }

  // ed2k 零网络先清完；magnet 走并发池
  const ed2kRows = todo.filter((r) => r.url.startsWith('ed2k://'))
  const magnetRows = todo.filter((r) => r.url.startsWith('magnet:'))
  for (const r of ed2kRows) {
    if (aborted) break
    await handleRow(r)
  }
  let cursor = 0
  const worker = async () => {
    while (!aborted) {
      const idx = cursor++
      if (idx >= magnetRows.length) return
      await handleRow(magnetRows[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, magnetRows.length) }, worker))

  const okRate = stats.ok + stats.no_meta + stats.no_hash + stats.err
  console.log('========== 统计 ==========')
  console.log(`处理=${done}/${todo.length} ok=${stats.ok}（http=${stats.viaHttp} dht=${stats.viaDht}）no_meta=${stats.no_meta} no_hash=${stats.no_hash} err=${stats.err}`)
  if (done) console.log(`成功率=${((stats.ok / done) * 100).toFixed(1)}%`)
  console.log(`明细 JSONL：${DRY ? '（dry 未产生）' : resultsPath}`)
  if (aborted) console.log('[sig] 中断退出：已写行保留，重跑自动续（fileTree IS NULL 口径）')
  await db.close()
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('[fatal]', e)
    process.exit(1)
  })
