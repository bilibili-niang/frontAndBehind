/**
 * 生成 uapis 官方限流排查报告（.docs/2026-09-03/uapis限流排查报告.md）
 * 汇总：key、provider 配置、本机/生产出口 IP、今日 app_log 里的请求量统计、429 时间线
 * 用法：npx tsx .temp/gen-uapi-report.ts
 */
import path from 'node:path'
import fs from 'node:fs'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    charset: 'utf8mb4'
  })

  // 1. provider 配置（key + siteFilters 等）
  const [rows] = await conn.query(
    `SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers' LIMIT 1`
  ) as any[]
  const providers = JSON.parse(rows[0]?.configValue || '[]')
  const uapi = providers.find((p: any) => p.type === 'uapi')

  // 2. 本机公网出口 IP
  let myIp = '(获取失败)'
  try {
    myIp = (await (await fetch('https://api.ipify.org')).text()).trim()
  } catch {}

  // 3. app_log 统计（⚠️ app_log.createdAt 慢真实 ~8h，窗口 INTERVAL 32 HOUR ≈ 真实 24h）
  const stat = async (label: string, like: string) => {
    const [r] = await conn.query(
      `SELECT COUNT(*) AS n, MIN(createdAt) AS first, MAX(createdAt) AS last FROM app_log
       WHERE message LIKE ? AND createdAt >= DATE_SUB(NOW(), INTERVAL 32 HOUR)`,
      [`%${like}%`]
    ) as any[]
    return { label, n: r[0].n, first: r[0].first, last: r[0].last }
  }
  const s429 = await stat('429 限流错误', '搜索接口限流(429)')
  const sKw = await stat('处理关键词次数（每次≥1次 aggregate）', '处理关键词')
  const sTask = await stat('爬取任务启动次数', '任务开始，')
  const sSite = await stat('站内搜索回退（siteFilters 全空时额外打一次 aggregate）', '站内搜索全部为空')
  const sMd = await stat('tomarkdown 二级解析完成（可能也计额度？）', 'fetchMarkdown] 完成')

  const [first429] = await conn.query(
    `SELECT createdAt FROM app_log WHERE message LIKE '%搜索接口限流(429)%' AND createdAt >= DATE_SUB(NOW(), INTERVAL 32 HOUR) ORDER BY createdAt ASC LIMIT 1`
  ) as any[]
  await conn.end()

  const md = `# uapis.cn 聚合搜索接口限流排查报告

> 生成时间：${new Date().toISOString()}（UTC）｜ 由 .temp/gen-uapi-report.ts 自动汇总，可重跑刷新

## 1. 账号与凭据

| 项 | 值 |
|----|----|
| API Key | \`${uapi?.config?.apiKey || '未找到'}\` |
| provider 名称 | ${uapi?.name || '-'}（id: ${uapi?.id || '-'}） |
| 配置来源 | 本系统 cron_config 表（单实例，dev 与生产共用同一 key） |

## 2. 请求方出口 IP

| 环境 | IP |
|------|-----|
| 本地开发机（家宽） | ${myIp} |
| 生产服务器（腾讯云） | 122.51.117.18 |

⚠️ dev 与生产**两个后端进程共用同一 key**，两边都有定时爬取任务在跑。

## 3. 请求配置（复现样例）

**聚合搜索（主接口）**

\`\`\`bash
curl -X POST https://uapis.cn/api/v1/search/aggregate \\
  -H 'Content-Type: application/json' \\
  -d '{"query":"假面骑士","key":"<上方 API Key>","limit":10,"page":1}'
\`\`\`

- Method：POST；Body JSON：\`{ query, key, limit, page }\`；无其它 header
- 站内搜索模式会以 \`${(uapi?.config?.siteFilters || []).length} 个 site: 域名\` 逐站并发调同一接口（siteFilters：${JSON.stringify(uapi?.config?.siteFilters || [])}）

**网页转 Markdown（二级解析）**

\`\`\`bash
curl -X POST 'https://uapis.cn/api/v1/web/tomarkdown/async?url=<页面>&key=<上方 API Key>'
# 每 2s 轮询 GET https://uapis.cn/api/v1/web/tomarkdown/async/<task_id>?key=<key>
\`\`\`

## 4. 429 响应原文

\`\`\`json
{
  "code": "RATE_LIMIT_EXCEEDED",
  "message": "您今日的搜索次数已达上限（40次/天），请明天再试"
}
\`\`\`

HTTP 429。我方日志首次出现：${first429[0]?.createdAt || '(近 24h 内无)'}（DB 时区存储，比北京时间慢 8h）

## 5. 我方近 24h 请求量统计（app_log 实测）

| 指标 | 次数 | 时间范围（DB 时区） |
|------|------|--------------------|
| ${s429.label} | ${s429.n} | ${s429.first} ~ ${s429.last} |
| ${sKw.label} | ${sKw.n} | ${sKw.first} ~ ${sKw.last} |
| ${sTask.label} | ${sTask.n} | ${sTask.first} ~ ${sTask.last} |
| ${sSite.label} | ${sSite.n} | ${sSite.first} ~ ${sSite.last} |
| ${sMd.label} | ${sMd.n} | ${sMd.first} ~ ${sMd.last} |

## 6. 疑问点（请官方帮忙确认）

1. **额度计数口径**：\`/api/v1/web/tomarkdown/async\` 的提交/轮询是否也计入每日 40 次搜索额度？我方一次搜索会附带 1~3 个页面的转 Markdown 任务
2. **站内搜索多域名并发**：一次用户搜索按 siteFilters 拆成多次 aggregate 请求，是按"用户搜索次数"还是"API 请求数"计额度？
3. **多出口 IP 并发同一 key**：dev（${myIp}）与生产（122.51.117.18）同时使用同一 key，是否触发风控降级或按 IP 分别计数？
4. 如按 API 请求数计：请帮忙核对上方统计与我方计数的差异（若我方实际请求数未到 40 仍被限，请查计数）
`

  const out = path.resolve(__dirname, '..', '.docs', '2026-09-03', 'uapis限流排查报告.md')
  fs.writeFileSync(out, md, 'utf8')
  console.log('已生成:', out)
  console.log('本机出口 IP:', myIp, '| uapi key:', String(uapi?.config?.apiKey || '').slice(0, 8) + '...')
  console.log('统计: 429=', s429.n, '关键词=', sKw.n, '任务=', sTask.n, '站内回退=', sSite.n, 'tomarkdown完成=', sMd.n)
}

main().catch(e => {
  console.error('ERR', e)
  process.exit(1)
})
