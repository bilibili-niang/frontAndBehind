/**
 * 临时脚本：通过接口为指定 share 手动匹配 TMDB
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/manual-match-share-tmdb.ts <shareId> [type]
 *     → dry-run：登录 + 搜索 TMDB，打印候选列表，不写库
 *   npx tsx ../../../.temp/manual-match-share-tmdb.ts <shareId> [type] --bind <tmdbId>
 *     → 调 /admin/share/tmdb-manual-bind 绑定指定条目，并回读验证
 *
 * 示例：
 *   npx tsx ../../../.temp/manual-match-share-tmdb.ts 9bad8fea7f10406a80b167454d7c5971 movie
 *   npx tsx ../../../.temp/manual-match-share-tmdb.ts 9bad8fea7f10406a80b167454d7c5971 movie --bind 496243
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

/** Windows 下动态 import 绝对路径必须转 file:// URL */
const importAbs = (p: string) => import(pathToFileURL(p).href)

// ---------- 加载 env（db 连接 + 端口） ----------
const appDir = path.resolve(__dirname, '../backend/apps/crossPlatformBackend')
for (const f of ['.env.development', '.env']) {
  try {
    for (const line of fs.readFileSync(path.join(appDir, f), 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  } catch {}
}

const SHARE_ID = process.argv[2]
const MEDIA_TYPE = (process.argv[3] === 'tv' ? 'tv' : 'movie')
const bindIdx = process.argv.indexOf('--bind')
const BIND_TMDB_ID = bindIdx > -1 ? Number(process.argv[bindIdx + 1]) : null
// --query 覆盖搜索词（默认用 share.title；标题是爬取搜索词时与资源真实内容不符，需人工指定）
const queryIdx = process.argv.indexOf('--query')
const QUERY_OVERRIDE = queryIdx > -1 ? process.argv[queryIdx + 1] : null
// --title 绑定成功后顺带修正 share.title（标题为爬取搜索词、与资源真实内容不符时用）
const titleIdx = process.argv.indexOf('--title')
const TITLE_OVERRIDE = titleIdx > -1 ? process.argv[titleIdx + 1] : null

const PORT = process.env.PORT || '3279'
const BASE = `http://localhost:${PORT}/api`

if (!SHARE_ID) {
  console.error('用法: tsx manual-match-share-tmdb.ts <shareId> [movie|tv] [--bind <tmdbId>]')
  process.exit(1)
}

// ---------- HTTP 小工具 ----------
async function api(method: string, urlPath: string, token?: string, body?: any) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const json: any = await res.json().catch(() => null)
  return { status: res.status, json }
}

async function main() {
  // ① 直查 DB：确认记录存在 + 当前匹配状态（连接保持到脚本结束，中途 close 后模块缓存无法重开）
  const seq = (await importAbs(path.join(appDir, 'src/config/db'))).default
  const Share = (await importAbs(path.join(appDir, 'src/schema/share/Share'))).default
  const row: any = await Share.findByPk(SHARE_ID)
  if (!row) {
    console.error(`❌ share ${SHARE_ID} 不存在`)
    await seq.close()
    process.exit(1)
  }
  console.log('① 目标记录:')
  console.log(JSON.stringify({
    id: row.id,
    title: row.title,
    status: row.status,
    manualMatch: row.manualMatch,
    tmdbMeta: row.tmdbMeta ?? null
  }, null, 2))

  // ② 登录拿 token
  const login = await api('POST', '/user/login', undefined, { userName: 'admin', password: '123456' })
  const token = login.json?.data?.token
  if (!login.json?.success || !token) {
    console.error(`❌ 登录失败: HTTP ${login.status}`, JSON.stringify(login.json))
    process.exit(1)
  }
  console.log(`\n② 登录成功（admin），token 已获取`)

  // ③ 搜索 TMDB（--query 优先，默认 share.title）
  const query = String(QUERY_OVERRIDE || row.title || '').trim()
  if (!query) {
    console.error('❌ 记录标题为空，无法搜索')
    process.exit(1)
  }
  const search = await api('GET', `/admin/share/tmdb-search?query=${encodeURIComponent(query)}&type=${MEDIA_TYPE}`, token)
  if (!search.json?.success) {
    console.error(`❌ 搜索失败: HTTP ${search.status}`, JSON.stringify(search.json))
    process.exit(1)
  }
  const results: any[] = search.json.data?.results || []
  console.log(`\n③ TMDB 搜索 "${query}" (type=${MEDIA_TYPE})，共 ${search.json.data?.totalResults ?? 0} 条，前 ${results.length} 条:`)
  results.forEach((r, i) => {
    console.log(`   [${i}] tmdbId=${r.tmdbId}  ${r.title} (${r.year ?? '?'})  ⭐${r.voteAverage ?? '-'}  ${r.originalTitle ?? ''}`)
  })

  // ④ 绑定（显式 --bind 才执行）
  if (BIND_TMDB_ID) {
    const bind = await api('POST', '/admin/share/tmdb-manual-bind', token, {
      shareId: SHARE_ID,
      tmdbId: BIND_TMDB_ID,
      mediaType: MEDIA_TYPE
    })
    if (!bind.json?.success) {
      console.error(`❌ 绑定失败: HTTP ${bind.status}`, JSON.stringify(bind.json))
      process.exit(1)
    }
    console.log(`\n④ 绑定成功:`, JSON.stringify(bind.json.data, null, 2))

    // ④-b 可选：修正 share.title（标题为爬取搜索词与资源不符时）
    if (TITLE_OVERRIDE) {
      await Share.update({ title: TITLE_OVERRIDE }, { where: { id: SHARE_ID } })
      console.log(`④-b title 已修正: "${row.title}" → "${TITLE_OVERRIDE}"`)
    }

    // ⑤ 回读 DB 验证
    const fresh: any = await Share.findByPk(SHARE_ID)
    console.log('\n⑤ 回读验证:')
    console.log(JSON.stringify({
      title: fresh?.title,
      manualMatch: fresh?.manualMatch,
      tmdbMeta: fresh?.tmdbMeta ? { title: fresh.tmdbMeta.title, year: fresh.tmdbMeta.year, tmdbId: fresh.tmdbMeta.tmdbId, manualMatched: fresh.tmdbMeta.manualMatched } : null
    }, null, 2))
  } else {
    console.log(`\n④ dry-run 结束（未绑定）。确认目标后加参数执行：`)
    console.log(`   npx tsx ../../../.temp/manual-match-share-tmdb.ts ${SHARE_ID} ${MEDIA_TYPE} --bind <tmdbId>`)
  }

  await seq.close()
}

main().catch(err => {
  console.error('❌ 失败:', err?.message || err)
  process.exit(1)
})
