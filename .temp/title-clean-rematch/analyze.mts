/**
 * notFound 条目标题脏模式分析（2026-10-04，只读）：
 * 拉取全部 notFound 条目标题，按清洗函数将要处理的模式分类统计，指导清洗规则设计。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/title-clean-rematch/analyze.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id, title, kind, seasonNumber FROM share_item WHERE matchStatus='notFound'`)
  const items = rows as any[]
  console.log('notFound 总数:', items.length)

  const kinds: Record<string, number> = {}
  const patterns: Record<string, number> = {}
  const samples: Record<string, string[]> = {}
  const bump = (k: string, title: string) => {
    patterns[k] = (patterns[k] ?? 0) + 1
    if (!samples[k]) samples[k] = []
    if (samples[k].length < 3) samples[k].push(title.slice(0, 46))
  }
  for (const it of items) {
    kinds[it.kind] = (kinds[it.kind] ?? 0) + 1
    const t = String(it.title)
    if (/\.(mp4|mkv|avi|rmvb|ts|wmv|flv)$/i.test(t)) bump('扩展名尾巴', t)
    if (/\[[^\]]{2,40}\]/.test(t) || /【[^】]{2,40}】/.test(t)) bump('方括号技术段', t)
    if (/[（(][^）)]{2,30}[）)]/.test(t)) bump('圆括号段', t)
    if (/~|～/.test(t)) bump('波浪干扰符', t)
    if (/[\u4e00-\u9fff][a-zA-Z][\u4e00-\u9fff]/.test(t)) bump('CJK间插字母', t)
    if (/(1080|720|2160|4k|BD|BluRay|HEVC|x264|WEB[-.]?Rip|ATVP|DD5)/i.test(t)) bump('技术参数词', t)
    if (/^S\d{1,2}[\s.]/.test(t) || /第[一二三四五六七八九十\d]+季/.test(t)) bump('季前缀/季词', t)
    if (/\d{4}/.test(t)) bump('含年份', t)
    if (/(国语|中字|简繁|字幕|音轨|官中)/.test(t)) bump('音轨字幕词', t)
    if (/torrent|lnk$/i.test(t)) bump('杂文件', t)
    if (t.length > 60) bump('超长标题(>60)', t)
  }
  console.log('\nkind 分布:', kinds)
  console.log('\n模式命中（可多命）:')
  const sorted = Object.entries(patterns).sort((a, b) => b[1] - a[1])
  for (const [k, n] of sorted) console.log(`  ${String(k).padEnd(12)} ${String(n).padStart(5)}  例: ${samples[k].join(' / ')}`)
  await conn.end()
}

void main()
