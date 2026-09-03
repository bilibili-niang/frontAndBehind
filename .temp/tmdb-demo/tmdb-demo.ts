/**
 * TMDB 最小化查询 demo（国内 DNS 污染 workaround：固定 IP 直连 + SNI）
 *
 * 背景：本机解析 api.themoviedb.org 被污染，直连/代理均不通。
 * 解法：用 CloudFront 真实 IP 直连（https servername 保持域名，TLS SNI/证书校验正常）。
 * IP 失效时换：https://dns.google/resolve?name=api.themoviedb.org&type=A 查最新 A 记录，
 *            或环境变量 TMDB_IP=1.2.3.4 覆盖。
 *
 * 凭据来源：.docs/tmdb信息.md（v4 Bearer Token 主用；API Key v3 备用）
 * 用法：npx tsx .temp/tmdb-demo/tmdb-demo.ts [影片名]
 */
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'

/** 凭据直接从 .docs/tmdb信息.md 读取，避免手抄出错；env 可覆盖 */
function loadCreds(): { accessToken: string; apiKey: string } {
  if (process.env.TMDB_TOKEN && process.env.TMDB_API_KEY)
    return { accessToken: process.env.TMDB_TOKEN, apiKey: process.env.TMDB_API_KEY }
  const doc = fs.readFileSync(path.resolve(__dirname, '../../.docs/tmdb信息.md'), 'utf8')
  const accessToken = doc.match(/访问令牌:\s*\r?\n\s*(\S+)/)?.[1]
  const apiKey = doc.match(/API 密钥\s*\r?\n\s*(\S+)/)?.[1]
  if (!accessToken || !apiKey) throw new Error('.docs/tmdb信息.md 解析凭据失败')
  return { accessToken, apiKey }
}

const { accessToken: ACCESS_TOKEN, apiKey: API_KEY } = loadCreds()

const HOST = 'api.themoviedb.org'
const IP = process.env.TMDB_IP ?? '18.161.156.100'

/** 走固定 IP 访问 TMDB：host 填 IP，servername/Host 头保持域名 */
function tmdbGet(path: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(path, `https://${HOST}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        host: IP,
        path: url.pathname + url.search,
        servername: HOST, // TLS SNI 用域名，证书校验才通过
        headers: { host: HOST, accept: 'application/json', authorization: `Bearer ${ACCESS_TOKEN}` },
        timeout: 15000,
      },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () => {
          const { statusCode } = res
          if (statusCode && statusCode >= 400)
            return reject(new Error(`TMDB ${statusCode}: ${body.slice(0, 200)}`))
          try {
            resolve(JSON.parse(body))
          } catch {
            reject(new Error(`非 JSON 响应: ${body.slice(0, 200)}`))
          }
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('请求超时(15s)')))
    req.on('error', reject)
  })
}

async function main() {
  const query = process.argv[2] ?? '星际穿越'

  // 1. 搜索影片（zh-CN 优先返回中文标题）
  const search: any = await tmdbGet('/3/search/movie', { query, language: 'zh-CN', page: '1' })
  console.log(`\n[1] 搜索 "${query}" → 共 ${search.total_results} 条，取前 3 条：`)
  for (const m of search.results.slice(0, 3)) {
    console.log(`  - id=${m.id} | ${m.title} (${m.release_date}) | 评分 ${m.vote_average}`)
  }

  // 2. 取第一条详情
  const top = search.results[0]
  if (!top) return console.log('无结果')
  const detail: any = await tmdbGet(`/3/movie/${top.id}`, { language: 'zh-CN' })
  console.log(`\n[2] 详情 id=${detail.id}`)
  console.log(`  标题：${detail.title}  原名：${detail.original_title}`)
  console.log(`  上映：${detail.release_date}  片长：${detail.runtime} 分钟  评分：${detail.vote_average}`)
  console.log(`  类型：${detail.genres.map((g: any) => g.name).join(' / ')}`)
  console.log(`  海报：https://image.tmdb.org/t/p/w500${detail.poster_path}`)
  console.log(`  简介：${detail.overview.slice(0, 100)}...`)

  // 3. 备用鉴权方式验证（API Key v3，query 参数 + 固定 IP）
  const keyRes: any = await tmdbGet(`/3/movie/${top.id}`, { api_key: API_KEY, language: 'zh-CN' })
  console.log(`\n[3] API Key(v3) 鉴权：✅ 可用（返回 "${keyRes.title}"）`)
}

main().catch((e) => {
  console.error('查询失败：', e.message)
  process.exit(1)
})
