/**
 * kind 修正 + 待处理队列重置（2026-10-05）：
 * 10 条 pending + 8 条 notFound（海贼王衍生/剧集合集等）——kind 被错标 movie，
 * 自动匹配按 kind 过滤候选源时 tv 剧集永远搜不到。按标题事实修正 kind，
 * notFound 有匹配通道的重置为 pending（让 cron 重新搜索收录）。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/title-clean-rematch/fix-kind.mts [--dry]
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })
const DRY = process.argv.includes('--dry')

/** 标题 → 正确 kind（人工判定：季数合集/剧集=tv，电影系列/剧场版=movie，漫画=book） */
const KIND_FIX: Array<{ match: RegExp; kind: 'movie' | 'tv' | 'book' }> = [
  { match: /海贼王.*漫画|漫画.*海贼王/, kind: 'book' },
  // 剧场版=电影（优先于 tv 规则匹配）
  { match: /海贼王.*剧场版/, kind: 'movie' },
  { match: /海贼王/, kind: 'tv' },
  { match: /疑犯追踪|继承之战|曼洛达人|辉夜大小姐|韩剧.*季合集/, kind: 'tv' },
  { match: /谍影重重|惊声尖笑|误杀瞒天记|怪化猫|黑镜/, kind: 'movie' }
]

function fixKind(title: string, current: string): string {
  for (const rule of KIND_FIX) {
    if (rule.match.test(title)) return rule.kind
  }
  return current
}

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id, title, kind, matchStatus FROM share_item
    WHERE (matchStatus='pending' OR matchStatus='notFound') AND kind IN ('movie','tv','book','game','other')
    AND (title LIKE '%海贼王%' OR title LIKE '%疑犯追踪%' OR title LIKE '%继承之战%' OR title LIKE '%曼洛达人%'
      OR title LIKE '%辉夜大小姐%' OR title LIKE '%谍影重重%' OR title LIKE '%惊声尖笑%' OR title LIKE '%误杀瞒天记%'
      OR title LIKE '%怪化猫%' OR title LIKE '%黑镜%' OR title LIKE '%韩剧%')`)
  const items = rows as any[]
  console.log(`命中 ${items.length} 条${DRY ? '（DRY）' : ''}`)

  let fixed = 0
  const toPending: string[] = []
  for (const it of items) {
    const newKind = fixKind(String(it.title), String(it.kind))
    if (newKind === it.kind) continue
    fixed++
    console.log(`  ${it.title.slice(0, 30)}: ${it.kind} → ${newKind}`)
    if (!DRY) {
      await conn.query(`UPDATE share_item SET kind=? WHERE id=?`, [newKind, it.id])
      if (it.matchStatus === 'notFound') toPending.push(String(it.id))
    }
  }
  console.log(`kind 修正 ${fixed} 条`)

  // notFound 且已修 kind 的 → 重置 pending 让 cron 重新搜索
  if (!DRY && toPending.length) {
    await conn.query(`UPDATE share_item SET matchStatus='pending' WHERE id IN (${toPending.map(() => '?').join(',')})`, toPending)
    console.log(`重置 pending ${toPending.length} 条`)
  } else if (DRY) {
    console.log(`（DRY）将重置 pending ${toPending.length} 条`)
  }
  await conn.end()
}

void main()
